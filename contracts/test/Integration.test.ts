import { expect } from "chai";
import { ethers } from "hardhat";

describe("Integration (18.1 + 18.2)", function () {
  let factory: any;
  let marketplace: any;
  let album: any;
  let creator: any;
  let buyer: any;

  const packPrice = ethers.parseEther("0.01");
  const stickerPrice = ethers.parseEther("0.1");

  beforeEach(async function () {
    [creator, buyer] = await ethers.getSigners();

    const Factory = await ethers.getContractFactory("KickMintAlbumFactory");
    factory = await Factory.deploy();
    await factory.waitForDeployment();

    const Marketplace = await ethers.getContractFactory("KickMintMarketplace");
    marketplace = await Marketplace.deploy(await factory.getAddress());
    await marketplace.waitForDeployment();

    const tx = await factory.connect(creator).createAlbum(
      "Integration Album",
      ["ipfs://Qm1", "ipfs://Qm2", "ipfs://Qm3"],
      packPrice,
      3,
      [60, 30, 10]
    );
    const receipt = await tx.wait();
    const event = receipt!.logs.find(
      (log: any) => log.topics[0] === factory.interface.getEvent("AlbumCreated")!.topicHash
    );
    const parsed = factory.interface.parseLog({ topics: event!.topics as string[], data: event!.data });
    album = await ethers.getContractAt("KickMintAlbumTemplate", parsed!.args.albumContract);
  });

  // 18.1 — Deploy completo + buyPack
  it("18.1: should deploy factory, create album, buyPack, and verify balances", async function () {
    // Album is already created in beforeEach

    // Creator buys a pack
    await album.connect(creator).buyPack({ value: packPrice });

    let totalMinted = 0n;
    for (let i = 1; i <= 3; i++) {
      totalMinted += await album.balanceOf(creator.address, i);
    }
    expect(totalMinted).to.equal(3n);

    // Factory views
    const allAlbums = await factory.getAllAlbums();
    expect(allAlbums.length).to.equal(1);

    const creatorAlbums = await factory.getAlbumsByCreator(creator.address);
    expect(creatorAlbums.length).to.equal(1);

    const isKickMint = await factory.isKickMintAlbum(await album.getAddress());
    expect(isKickMint).to.be.true;
  });

  // 18.2 — listSticker → buySticker
  it("18.2: should list, buy, and verify fee split", async function () {
    // Creator buys a pack to get stickers
    await album.connect(creator).buyPack({ value: packPrice });

    // Creator lists token 1
    await album.connect(creator).setApprovalForAll(await marketplace.getAddress(), true);
    const txList = await marketplace.connect(creator).listSticker(await album.getAddress(), 1, stickerPrice);
    const receiptList = await txList.wait();
    const eventList = receiptList!.logs.find(
      (log: any) => log.topics[0] === marketplace.interface.getEvent("Listed")!.topicHash
    );
    const parsedList = marketplace.interface.parseLog({ topics: eventList!.topics as string[], data: eventList!.data });
    const listingId = parsedList!.args.listingId;

    // Verify escrow
    const escrowBalance = await album.balanceOf(await marketplace.getAddress(), 1);
    expect(escrowBalance).to.equal(1n);

    // Buyer purchases
    const sellerBalanceBefore = await ethers.provider.getBalance(creator.address);
    const marketBalanceBefore = await ethers.provider.getBalance(await marketplace.getAddress());

    const txBuy = await marketplace.connect(buyer).buySticker(listingId, { value: stickerPrice });
    const receiptBuy = await txBuy.wait();
    const gasCost = receiptBuy!.gasUsed * receiptBuy!.gasPrice;

    // Verify token transferred to buyer
    const buyerBalance = await album.balanceOf(buyer.address, 1);
    expect(buyerBalance).to.equal(1n);

    // Verify escrow released
    const escrowAfter = await album.balanceOf(await marketplace.getAddress(), 1);
    expect(escrowAfter).to.equal(0n);

      // Verify seller payment (97.5%)
      const fee = (stickerPrice * 250n) / 10000n;
      const sellerAmount = stickerPrice - fee;
      const sellerBalanceAfter = await ethers.provider.getBalance(creator.address);
      const actualReceived = sellerBalanceAfter - sellerBalanceBefore;
      expect(actualReceived).to.be.closeTo(sellerAmount, ethers.parseEther("0.002"));

    // Verify listing marked sold
    const listing = await marketplace.getListing(listingId);
    expect(listing.status).to.equal(1); // Sold

    // Verify Sold event
    await expect(txBuy).to.emit(marketplace, "Sold").withArgs(listingId, buyer.address, stickerPrice);
  });
});
