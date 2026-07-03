import { expect } from "chai";
import { ethers } from "hardhat";
import fc from "fast-check";

async function readRarityWeights(contract: any): Promise<number[]> {
  const weights: number[] = [];
  let index = 0;
  while (true) {
    try {
      const w = await contract.rarityWeights(index);
      weights.push(Number(w));
      index++;
    } catch {
      break;
    }
  }
  return weights;
}

describe("KickMintAlbumTemplate", function () {
  let owner: any;
  let user: any;
  const validName = "Test Album";
  const validURIs = ["ipfs://QmTest1", "ipfs://QmTest2", "ipfs://QmTest3"];
  const validPrice = ethers.parseEther("0.01");
  const validStickersPerPack = 3;
  const validWeights = [60, 30, 10];

  beforeEach(async function () {
    [owner, user] = await ethers.getSigners();
  });

  async function deployTemplate(
    name: string = validName,
    uris: string[] = validURIs,
    price: bigint = validPrice,
    stickersPerPack: number = validStickersPerPack,
    weights: number[] = validWeights
  ): Promise<any> {
    const factory = await ethers.getContractFactory("KickMintAlbumTemplate");
    const contract = await factory.deploy(name, uris, price, stickersPerPack, weights);
    await contract.waitForDeployment();
    return contract;
  }

  // ── Unit Tests (2.5) ────────────────────────────────────────────────

  describe("Constructor (2.5)", function () {
    it("should deploy with valid parameters", async function () {
      const album = await deployTemplate();
      expect(await album.albumName()).to.equal(validName);
      expect(await album.packPrice()).to.equal(validPrice);
      expect(await album.stickersPerPack()).to.equal(validStickersPerPack);
      const onChainWeights = await readRarityWeights(album);
      expect(onChainWeights).to.deep.equal(validWeights);
    });

    it("should revert if stickerURIs is empty", async function () {
      const Factory = await ethers.getContractFactory("KickMintAlbumTemplate");
      await expect(
        Factory.deploy(validName, [], validPrice, validStickersPerPack, validWeights)
      ).to.be.revertedWith("At least one sticker URI required");
    });

    it("should revert if stickersPerPack is 0", async function () {
      const Factory = await ethers.getContractFactory("KickMintAlbumTemplate");
      await expect(
        Factory.deploy(validName, validURIs, validPrice, 0, validWeights)
      ).to.be.revertedWith("StickersPerPack must be > 0");
    });

    it("should revert if packPrice is 0", async function () {
      const Factory = await ethers.getContractFactory("KickMintAlbumTemplate");
      await expect(
        Factory.deploy(validName, validURIs, 0, validStickersPerPack, validWeights)
      ).to.be.revertedWith("PackPrice must be > 0");
    });

    it("should revert if rarityWeights sum != 100", async function () {
      const Factory = await ethers.getContractFactory("KickMintAlbumTemplate");
      await expect(
        Factory.deploy(validName, validURIs, validPrice, validStickersPerPack, [50, 20, 10])
      ).to.be.revertedWith("RarityWeights must sum to 100");
    });
  });

  describe("buyPack (2.3)", function () {
    it("should mint exactly stickersPerPack tokens", async function () {
      const album = await deployTemplate();
      const tx = await album.connect(owner).buyPack({ value: validPrice });
      await tx.wait();

      let totalMinted = 0n;
      for (let i = 1; i <= validURIs.length; i++) {
        totalMinted += await album.balanceOf(owner.address, i);
      }
      expect(Number(totalMinted)).to.equal(validStickersPerPack);
    });

    it("should emit PackOpened event with correct stickerIds length", async function () {
      const album = await deployTemplate();
      await expect(album.connect(owner).buyPack({ value: validPrice }))
        .to.emit(album, "PackOpened")
        .withArgs(owner.address, (ids: any[]) => ids.length === validStickersPerPack);
    });

    it("should revert if ETH insufficient", async function () {
      const album = await deployTemplate();
      await expect(
        album.connect(owner).buyPack({ value: ethers.parseEther("0.001") })
      ).to.be.revertedWith("ETH insuficiente");
    });

    it("should mint tokenIds within valid range", async function () {
      const album = await deployTemplate();
      const tx = await album.connect(owner).buyPack({ value: validPrice });
      const receipt = await tx.wait();
      const event = receipt!.logs.find(
        (log: any) => log.topics[0] === album.interface.getEvent("PackOpened")!.topicHash
      );
      const parsed = album.interface.parseLog({ topics: event!.topics as string[], data: event!.data });
      const stickerIds = parsed!.args[1] as bigint[];
      for (const id of stickerIds) {
        expect(Number(id)).to.be.at.least(1);
        expect(Number(id)).to.be.at.most(validURIs.length);
      }
    });
  });

  describe("uri (2.4)", function () {
    it("should return correct URI for valid tokenId", async function () {
      const album = await deployTemplate();
      expect(await album.uri(1)).to.equal(validURIs[0]);
      expect(await album.uri(2)).to.equal(validURIs[1]);
    });

    it("should revert for invalid tokenId", async function () {
      const album = await deployTemplate();
      await expect(album.uri(0)).to.be.revertedWith("Invalid tokenId");
      await expect(album.uri(validURIs.length + 1)).to.be.revertedWith("Invalid tokenId");
    });
  });

  describe("Owner controls (2.4)", function () {
    it("should allow owner to setPackPrice", async function () {
      const album = await deployTemplate();
      const newPrice = ethers.parseEther("0.02");
      await album.setPackPrice(newPrice);
      expect(await album.packPrice()).to.equal(newPrice);
    });

    it("should revert setPackPrice from non-owner", async function () {
      const album = await deployTemplate();
      await expect(album.connect(user).setPackPrice(ethers.parseEther("0.02")))
        .to.be.revertedWithCustomError(album, "OwnableUnauthorizedAccount");
    });

    it("should allow owner to withdraw", async function () {
      const album = await deployTemplate();
      // Deposit ETH via buyPack
      await album.connect(owner).buyPack({ value: validPrice });
      const balanceBefore = await ethers.provider.getBalance(owner.address);
      const tx = await album.withdraw();
      const receipt = await tx.wait();
      const gasCost = receipt!.gasUsed * receipt!.gasPrice;
      const balanceAfter = await ethers.provider.getBalance(owner.address);
      // Owner gets back the pack price (minus gas)
      expect(balanceAfter + gasCost).to.be.closeTo(
        balanceBefore + validPrice,
        ethers.parseEther("0.001")
      );
    });

    it("should revert withdraw from non-owner", async function () {
      const album = await deployTemplate();
      await expect(album.connect(user).withdraw())
        .to.be.revertedWithCustomError(album, "OwnableUnauthorizedAccount");
    });
  });

  // ── Property-Based Tests (2.6 - 2.9) ─────────────────────────────────

  describe("Property 1: Constructor Parameter Round-Trip (2.6)", function () {
    it("should return exact constructor params", async function () {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 30 }),
          fc.array(fc.string(), { minLength: 1, maxLength: 5 }),
          fc.integer({ min: 1, max: 100 }),
          fc.integer({ min: 1, max: 10 }),
          fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 5 })
            .filter(arr => arr.reduce((a, b) => a + b, 0) === 100),
          async (name, uris, packPriceWei, stickersPerPack, weights) => {
            const Factory = await ethers.getContractFactory("KickMintAlbumTemplate");
            const album = await Factory.deploy(name, uris, BigInt(packPriceWei), stickersPerPack, weights);
            await album.waitForDeployment();

            expect(await album.albumName()).to.equal(name);
            expect(await album.packPrice()).to.equal(BigInt(packPriceWei));
            expect(Number(await album.stickersPerPack())).to.equal(stickersPerPack);
            const onChainWeights = await readRarityWeights(album);
            expect(onChainWeights).to.deep.equal(weights);
            for (let i = 0; i < uris.length; i++) {
              expect(await album.uri(i + 1)).to.equal(uris[i]);
            }
          }
        ),
        { numRuns: 50 }
      );
    });
  });

  describe("Property 2: RarityWeights Invalid Always Revert (2.7)", function () {
    it("should revert when sum != 100", async function () {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 10 })
            .filter(arr => arr.reduce((a, b) => a + b, 0) !== 100),
          async (weights) => {
            const Factory = await ethers.getContractFactory("KickMintAlbumTemplate");
            await expect(
              Factory.deploy("Test", ["ipfs://QmTest"], 10n ** 16n, 3, weights)
            ).to.be.revertedWith("RarityWeights must sum to 100");
          }
        ),
        { numRuns: 50 }
      );
    });
  });

  describe("Property 3: BuyPack Mints Exactly stickersPerPack (2.8)", function () {
    it("should mint exactly stickersPerPack tokens", async function () {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 5 }),
          fc.integer({ min: 1, max: 5 }),
          async (numStickers, spp) => {
            const uris = Array.from({ length: numStickers }, (_, i) => `ipfs://QmTest${i}`);
            const weights = [100];
            const price = ethers.parseEther("0.01");
            const Factory = await ethers.getContractFactory("KickMintAlbumTemplate");
            const album = await Factory.deploy("Test", uris, price, spp, [100]);
            await album.waitForDeployment();

            await album.connect(owner).buyPack({ value: price });
            let total = 0n;
            for (let i = 1; i <= numStickers; i++) {
              total += await album.balanceOf(owner.address, i);
            }
            expect(Number(total)).to.equal(spp);
          }
        ),
        { numRuns: 30 }
      );
    });
  });

  describe("Property 4: Owner Controls Are Exclusive (2.9)", function () {
    it("should revert non-owner setPackPrice and withdraw", async function () {
      const album = await deployTemplate();
      await expect(
        album.connect(user).setPackPrice(ethers.parseEther("0.05"))
      ).to.be.revertedWithCustomError(album, "OwnableUnauthorizedAccount");
      await expect(
        album.connect(user).withdraw()
      ).to.be.revertedWithCustomError(album, "OwnableUnauthorizedAccount");
    });
  });
});
