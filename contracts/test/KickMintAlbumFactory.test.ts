import { expect } from "chai";
import { ethers } from "hardhat";
import fc from "fast-check";

describe("KickMintAlbumFactory", function () {
  let factory: any;
  let owner: any;
  let creator: any;
  let other: any;

  const validName = "Test Album";
  const validURIs = ["ipfs://QmTest1", "ipfs://QmTest2"];
  const validPrice = ethers.parseEther("0.01");
  const validStickersPerPack = 3;
  const validWeights = [60, 40];

  beforeEach(async function () {
    [owner, creator, other] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("KickMintAlbumFactory");
    factory = await Factory.deploy();
    await factory.waitForDeployment();
  });

  // ── Unit Tests (3.4) ────────────────────────────────────────────────

  describe("createAlbum (3.4)", function () {
    it("should deploy album and emit AlbumCreated", async function () {
      const tx = await factory.connect(creator).createAlbum(
        validName, validURIs, validPrice, validStickersPerPack, validWeights
      );
      const receipt = await tx.wait();
      const event = receipt!.logs.find(
        (log: any) => log.topics[0] === factory.interface.getEvent("AlbumCreated")!.topicHash
      );
      const parsed = factory.interface.parseLog({ topics: event!.topics as string[], data: event!.data });
      expect(parsed!.args.creator).to.equal(creator.address);
      expect(parsed!.args.name).to.equal(validName);
    });

    it("should register album in getAllAlbums", async function () {
      await factory.connect(creator).createAlbum(
        validName, validURIs, validPrice, validStickersPerPack, validWeights
      );
      const albums = await factory.getAllAlbums();
      expect(albums.length).to.equal(1);
    });

    it("should register album in getAlbumsByCreator", async function () {
      const tx = await factory.connect(creator).createAlbum(
        validName, validURIs, validPrice, validStickersPerPack, validWeights
      );
      const receipt = await tx.wait();
      const event = receipt!.logs.find(
        (log: any) => log.topics[0] === factory.interface.getEvent("AlbumCreated")!.topicHash
      );
      const parsed = factory.interface.parseLog({ topics: event!.topics as string[], data: event!.data });
      const albumAddr = parsed!.args.albumContract;
      const creatorAlbums = await factory.getAlbumsByCreator(creator.address);
      expect(creatorAlbums).to.include(albumAddr);
    });

    it("should return true for isKickMintAlbum", async function () {
      const tx = await factory.connect(creator).createAlbum(
        validName, validURIs, validPrice, validStickersPerPack, validWeights
      );
      const receipt = await tx.wait();
      const event = receipt!.logs.find(
        (log: any) => log.topics[0] === factory.interface.getEvent("AlbumCreated")!.topicHash
      );
      const parsed = factory.interface.parseLog({ topics: event!.topics as string[], data: event!.data });
      const albumAddr = parsed!.args.albumContract;
      expect(await factory.isKickMintAlbum(albumAddr)).to.be.true;
    });
  });

  // ── Property-Based Tests (3.5, 3.6) ─────────────────────────────────

  describe("Property 5: Factory Registration Round-Trip (3.5)", function () {
    it("should register album in all views", async function () {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 20 }),
          fc.array(fc.string(), { minLength: 1, maxLength: 4 }),
          fc.integer({ min: 1, max: 100 }),
          fc.integer({ min: 1, max: 5 }),
          fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 4 })
            .filter(arr => arr.reduce((a, b) => a + b, 0) === 100),
          async (name, uris, priceWei, spp, weights) => {
            const tx = await factory.connect(creator).createAlbum(
              name, uris, BigInt(priceWei), spp, weights
            );
            const receipt = await tx.wait();
            const event = receipt!.logs.find(
              (log: any) => log.topics[0] === factory.interface.getEvent("AlbumCreated")!.topicHash
            );
            const parsed = factory.interface.parseLog({ topics: event!.topics as string[], data: event!.data });
            const albumAddr = parsed!.args.albumContract;

            const isKickMint = await factory.isKickMintAlbum(albumAddr);
            const creatorAlbums = await factory.getAlbumsByCreator(creator.address);
            const allAlbums = await factory.getAllAlbums();

            expect(isKickMint).to.be.true;
            expect(creatorAlbums.map((a: string) => a.toLowerCase())).to.include(albumAddr.toLowerCase());
            expect(allAlbums.map((a: string) => a.toLowerCase())).to.include(albumAddr.toLowerCase());
          }
        ),
        { numRuns: 30 }
      );
    });
  });

  describe("Property 6: isKickMintAlbum Rejects Arbitrary Addresses (3.6)", function () {
    it("should return false for random addresses", async function () {
      await fc.assert(
        fc.asyncProperty(
          fc.hexaString({ minLength: 40, maxLength: 40 }).map(h => "0x" + h.toLowerCase()),
          async (randomAddr) => {
            expect(await factory.isKickMintAlbum(randomAddr)).to.be.false;
          }
        ),
        { numRuns: 50 }
      );
    });

    it("should return false for itself (factory address)", async function () {
      expect(await factory.isKickMintAlbum(await factory.getAddress())).to.be.false;
    });

    it("should return false for EOA", async function () {
      expect(await factory.isKickMintAlbum(other.address)).to.be.false;
    });
  });
});
