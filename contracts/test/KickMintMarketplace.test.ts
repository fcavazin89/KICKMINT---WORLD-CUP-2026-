import { expect } from "chai";
import { ethers } from "hardhat";
import fc from "fast-check";

describe("KickMintMarketplace", function () {
  let factory: any;
  let marketplace: any;
  let album: any;
  let owner: any;
  let seller: any;
  let buyer: any;
  let other: any;

  const validPrice = ethers.parseEther("0.01");
  const stickerPrice = ethers.parseEther("0.1");

  beforeEach(async function () {
    [owner, seller, buyer, other] = await ethers.getSigners();

    const Factory = await ethers.getContractFactory("KickMintAlbumFactory");
    factory = await Factory.deploy();
    await factory.waitForDeployment();

    const Marketplace = await ethers.getContractFactory("KickMintMarketplace");
    marketplace = await Marketplace.deploy(await factory.getAddress());
    await marketplace.waitForDeployment();

    const tx = await factory.connect(seller).createAlbum(
      "Test Album",
      ["ipfs://Qm1", "ipfs://Qm2", "ipfs://Qm3"],
      validPrice,
      3,
      [60, 30, 10]
    );
    const receipt = await tx.wait();
    const event = receipt!.logs.find(
      (log: any) => log.topics[0] === factory.interface.getEvent("AlbumCreated")!.topicHash
    )!;
    const parsed = factory.interface.parseLog({ topics: event.topics as string[], data: event.data });
    const albumAddr = parsed!.args.albumContract;
    album = await ethers.getContractAt("KickMintAlbumTemplate", albumAddr);
    await album.connect(seller).buyPack({ value: validPrice });
  });

  async function pickOwnedTokenId(): Promise<number> {
    for (let i = 1; i <= 3; i++) {
      const bal = await album.balanceOf(seller.address, i);
      if (bal > 0n) return i;
    }
    return 1;
  }

  async function listSticker(tokenId?: number, price: bigint = stickerPrice) {
    if (tokenId === undefined) tokenId = await pickOwnedTokenId();
    else {
      const bal = await album.balanceOf(seller.address, tokenId);
      if (bal === 0n) tokenId = await pickOwnedTokenId();
    }
    await album.connect(seller).setApprovalForAll(await marketplace.getAddress(), true);
    const tx = await marketplace.connect(seller).listSticker(await album.getAddress(), tokenId, price);
    const receipt = await tx.wait();
    const event = receipt!.logs.find(
      (log: any) => log.topics[0] === marketplace.interface.getEvent("Listed")!.topicHash
    )!;
    const parsed = marketplace.interface.parseLog({ topics: event.topics as string[], data: event.data });
    return parsed!.args.listingId as bigint;
  }

  // ── Unit Tests (4.5) ────────────────────────────────────────────────

  describe("listSticker (4.2)", function () {
    it("should create listing and emit Listed", async function () {
      const listingId = await listSticker();
      const listing = await marketplace.getListing(listingId);
      expect(listing.seller).to.equal(seller.address);
      expect(listing.status).to.equal(0); // Active
    });

    it("should revert for non-KickMint album", async function () {
      await expect(
        marketplace.connect(seller).listSticker(other.address, 1, stickerPrice)
      ).to.be.revertedWith("Not a KickMint album");
    });
  });

  describe("buySticker (4.3)", function () {
    it("should transfer token to buyer", async function () {
      const listingId = await listSticker();
      const buyerBalanceBefore = await album.balanceOf(buyer.address, 1);
      await marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice });
      const buyerBalanceAfter = await album.balanceOf(buyer.address, 1);
      expect(buyerBalanceAfter).to.equal(buyerBalanceBefore + 1n);
    });

    it("should pay seller correct amount", async function () {
      const listingId = await listSticker();
      const sellerBalanceBefore = await ethers.provider.getBalance(seller.address);
      await marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice });
      const sellerBalanceAfter = await ethers.provider.getBalance(seller.address);
      const fee = (stickerPrice * 250n) / 10000n;
      const sellerAmount = stickerPrice - fee;
      // Seller receives stickerPrice - fee, but also paid gas for listing
      // Use closeTo to account for gas costs
      const actualReceived = sellerBalanceAfter - sellerBalanceBefore;
      expect(actualReceived).to.be.closeTo(sellerAmount, ethers.parseEther("0.002"));
    });

    it("should revert if insufficient ETH", async function () {
      const listingId = await listSticker();
      await expect(
        marketplace.connect(buyer).buySticker(listingId, { value: ethers.parseEther("0.01") })
      ).to.be.revertedWith("Insufficient ETH");
    });

    it("should revert if listing not active", async function () {
      const listingId = await listSticker();
      await marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice });
      await expect(
        marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice })
      ).to.be.revertedWith("Listing not active");
    });

    it("should emit Sold event", async function () {
      const listingId = await listSticker();
      await expect(
        marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice })
      ).to.emit(marketplace, "Sold").withArgs(listingId, buyer.address, stickerPrice);
    });
  });

  describe("cancelListing (4.4)", function () {
    it("should return token to seller and emit Cancelled", async function () {
      const listingId = await listSticker();
      const sellerBalanceBefore = await album.balanceOf(seller.address, 1);
      await expect(marketplace.connect(seller).cancelListing(listingId))
        .to.emit(marketplace, "Cancelled").withArgs(listingId);
      const sellerBalanceAfter = await album.balanceOf(seller.address, 1);
      expect(sellerBalanceAfter).to.equal(sellerBalanceBefore + 1n);
    });

    it("should revert if not seller", async function () {
      const listingId = await listSticker();
      await expect(
        marketplace.connect(buyer).cancelListing(listingId)
      ).to.be.revertedWith("Not the seller");
    });
  });

  describe("withdrawFees (4.5)", function () {
    it("should allow owner to withdraw accumulated fees", async function () {
      const listingId = await listSticker();
      await marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice });
      const ownerBalanceBefore = await ethers.provider.getBalance(owner.address);
      const tx = await marketplace.connect(owner).withdrawFees();
      const receipt = await tx.wait();
      const gasCost = receipt!.gasUsed * receipt!.gasPrice;
      const ownerBalanceAfter = await ethers.provider.getBalance(owner.address);
      const fee = (stickerPrice * 250n) / 10000n;
      expect(ownerBalanceAfter + gasCost - ownerBalanceBefore).to.equal(fee);
    });

    it("should revert if no fees", async function () {
      await expect(marketplace.connect(owner).withdrawFees()).to.be.revertedWith("No fees to withdraw");
    });
  });

  // ── Property-Based Tests (4.7 - 4.12) ───────────────────────────────

  describe("Property 10: listSticker Rejects Non-KickMint (4.7)", function () {
    it("should revert for non-factory album addresses", async function () {
      await fc.assert(
        fc.asyncProperty(
          fc.hexaString({ minLength: 40, maxLength: 40 }).map(h => "0x" + h.toLowerCase()),
          fc.integer({ min: 1, max: 10 }),
          fc.integer({ min: 1, max: 100 }),
          async (addr, tokenId, price) => {
            await expect(
              marketplace.connect(seller).listSticker(addr, tokenId, BigInt(price) * 10n ** 15n)
            ).to.be.revertedWith("Not a KickMint album");
          }
        ),
        { numRuns: 30 }
      );
    });
  });

  describe("Property 13: cancelListing Seller-Only (4.10)", function () {
    it("should revert for non-seller", async function () {
      const listingId = await listSticker();
      await expect(
        marketplace.connect(other).cancelListing(listingId)
      ).to.be.revertedWith("Not the seller");
    });
  });

  describe("Property 15: buySticker on Non-Active Listing (4.12)", function () {
    it("should revert for Sold listing", async function () {
      const listingId = await listSticker();
      await marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice });
      await expect(
        marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice })
      ).to.be.revertedWith("Listing not active");
    });

    it("should revert for Cancelled listing", async function () {
      const listingId = await listSticker(2, stickerPrice);
      await marketplace.connect(seller).cancelListing(listingId);
      await expect(
        marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice })
      ).to.be.revertedWith("Listing not active");
    });
  });
});
