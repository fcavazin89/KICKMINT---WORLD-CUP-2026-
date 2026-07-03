import { expect } from "chai";
import { ethers } from "hardhat";

describe("Reentrancy Guard (4.6)", function () {
  let factory: any;
  let marketplace: any;
  let album: any;
  let deployer: any;
  let seller: any;
  let buyer: any;

  const packPrice = ethers.parseEther("0.01");
  const stickerPrice = ethers.parseEther("0.1");

  beforeEach(async function () {
    [deployer, seller, buyer] = await ethers.getSigners();

    const Factory = await ethers.getContractFactory("KickMintAlbumFactory");
    factory = await Factory.deploy();
    await factory.waitForDeployment();

    const Marketplace = await ethers.getContractFactory("KickMintMarketplace");
    marketplace = await Marketplace.deploy(await factory.getAddress());
    await marketplace.waitForDeployment();

    const tx = await factory.connect(seller).createAlbum(
      "Test",
      ["ipfs://Qm1", "ipfs://Qm2"],
      packPrice,
      3,
      [50, 50]
    );
    const receipt = await tx.wait();
    const event = receipt!.logs.find(
      (log: any) => log.topics[0] === factory.interface.getEvent("AlbumCreated")!.topicHash
    );
    const parsed = factory.interface.parseLog({ topics: event!.topics as string[], data: event!.data });
    album = await ethers.getContractAt("KickMintAlbumTemplate", parsed!.args.albumContract);

    await album.connect(seller).buyPack({ value: packPrice });
    await album.connect(seller).setApprovalForAll(await marketplace.getAddress(), true);
    await marketplace.connect(seller).listSticker(await album.getAddress(), 1, stickerPrice);
  });

  it("should prevent reentrancy on buySticker by a contract buyer", async function () {
    const Malicious = await ethers.getContractFactory("MaliciousBuyer");
    const malicious = await Malicious.deploy(await marketplace.getAddress());
    await malicious.waitForDeployment();

    // Outer buySticker should succeed, inner reentrant call should fail
    await expect(
      malicious.connect(buyer).attack(stickerPrice, 1, { value: stickerPrice })
    ).to.not.be.reverted;

    // Verify token was transferred to malicious contract
    const balance = await album.balanceOf(await malicious.getAddress(), 1);
    expect(balance).to.equal(1n);

    // Verify listing is Sold (status 1)
    const listing = await marketplace.getListing(1);
    expect(listing.status).to.equal(1);
  });

  it("should prevent reentrancy on cancelListing by a contract seller", async function () {
    const Malicious = await ethers.getContractFactory("MaliciousCanceller");
    const malicious = await Malicious.deploy(await marketplace.getAddress());
    await malicious.waitForDeployment();

    // Find which tokenId seller actually has to transfer (not escrowed token 1)
    const escrowedId = 1;
    const escrowBal = await album.balanceOf(await marketplace.getAddress(), escrowedId);
    let ownedToken = 0;
    for (let i = 1; i <= 2; i++) {
      const bal = await album.balanceOf(seller.address, i);
      if (bal > 0n) {
        ownedToken = i;
        break;
      }
    }
    // Must have at least one token
    if (ownedToken === 0) {
      // Seller has no tokens; buy another pack
      await album.connect(seller).buyPack({ value: packPrice });
      for (let i = 1; i <= 2; i++) {
        const bal = await album.balanceOf(seller.address, i);
        if (bal > 0n) {
          ownedToken = i;
          break;
        }
      }
    }

    await album.connect(seller).safeTransferFrom(
      seller.address, await malicious.getAddress(), ownedToken, 1, "0x"
    );

    // Malicious contract lists its token — the onERC1155Received callback attempts
    // cancelListing(1). Because listSticker is nonReentrant, the reentrant call reverts.
    await malicious.connect(buyer).listAndCancel(await album.getAddress(), ownedToken, stickerPrice);

    // Listing 1 should NOT have been cancelled (reentrant call was blocked)
    const listing = await marketplace.getListing(1);
    expect(listing.status).to.equal(0); // Still Active
  });
});
