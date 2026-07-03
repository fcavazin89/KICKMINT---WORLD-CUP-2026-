// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Test, console2} from "forge-std/Test.sol";
import {KickMintAlbumFactory} from "contracts/KickMintAlbumFactory.sol";
import {KickMintMarketplace} from "contracts/KickMintMarketplace.sol";
import {KickMintAlbumTemplate} from "contracts/KickMintAlbumTemplate.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";

contract MaliciousBuyer {
    KickMintMarketplace public immutable market;
    uint256 public reentrancyAttempts;

    constructor(address _market) {
        market = KickMintMarketplace(_market);
    }

    function attack(uint256 listingId) external payable {
        market.buySticker{value: msg.value}(listingId);
    }

    function onERC1155Received(address, address, uint256, uint256, bytes memory) external returns (bytes4) {
        reentrancyAttempts++;
        try market.buySticker{value: 0}(1) {} catch {}
        return 0xf23a6e61;
    }
}

contract MaliciousCanceller {
    KickMintMarketplace public immutable market;

    constructor(address _market) {
        market = KickMintMarketplace(_market);
    }

    function listAndCancel(address album, uint256 tokenId, uint256 price) external {
        KickMintAlbumTemplate(album).setApprovalForAll(address(market), true);
        market.listSticker(album, tokenId, price);
    }

    function onERC1155Received(address, address, uint256, uint256, bytes memory) external returns (bytes4) {
        try market.cancelListing(1) {} catch {}
        return 0xf23a6e61;
    }
}

contract MarketplaceTest is Test, ERC1155Holder {
    KickMintAlbumFactory public factory;
    KickMintMarketplace public marketplace;
    KickMintAlbumTemplate public album;

    address public owner = address(0x1234);
    address public seller = address(0xCAFE);
    address public buyer = address(0xBEEF);
    address public attacker = address(0xDEAD);
    uint256 public tokenToList;

    uint256 constant PACK_PRICE = 0.01 ether;
    uint256 constant STICKER_PRICE = 0.1 ether;

    string[] uris = ["ipfs://Qm1", "ipfs://Qm2", "ipfs://Qm3"];
    uint256[] weights = [60, 30, 10];

    function setUp() public {
        vm.startPrank(owner);
        factory = new KickMintAlbumFactory();
        marketplace = new KickMintMarketplace(address(factory));
        vm.stopPrank();

        vm.deal(buyer, 100 ether);
        vm.deal(attacker, 100 ether);
        vm.deal(seller, 100 ether);

        vm.startPrank(seller);
        address albumAddr = factory.createAlbum("P2P Album", uris, PACK_PRICE, 3, weights);
        album = KickMintAlbumTemplate(albumAddr);
        album.buyPack{value: PACK_PRICE}();
        album.setApprovalForAll(address(marketplace), true);
        // Find which tokenId seller actually owns
        tokenToList = 0;
        for (uint256 i = 1; i <= uris.length; i++) {
            if (album.balanceOf(seller, i) > 0) {
                tokenToList = i;
                break;
            }
        }
        if (tokenToList == 0) tokenToList = 1;
        marketplace.listSticker(address(album), tokenToList, STICKER_PRICE);
        vm.stopPrank();
    }

    // ── PENTEST 1: Reentrancy on buySticker ───────────────────────────
    function test_ReentrancyOnBuySticker() public {
        MaliciousBuyer mal = new MaliciousBuyer(address(marketplace));
        vm.deal(address(mal), STICKER_PRICE);
        vm.prank(address(mal));
        mal.attack{value: STICKER_PRICE}(1);
        KickMintMarketplace.Listing memory listing = marketplace.getListing(1);
        assertEq(mal.reentrancyAttempts(), 1, "Reentrancy should have been attempted once");
        assertEq(album.balanceOf(address(mal), listing.tokenId), 1, "Malicious should have token");
        assertEq(album.balanceOf(address(marketplace), listing.tokenId), 0, "Escrow should be empty");
    }

    // ── PENTEST 2: Cross-function reentrancy (list → cancel) ─────────
    function test_ReentrancyOnCancelListing() public {
        MaliciousCanceller mal = new MaliciousCanceller(address(marketplace));
        uint256 tokenToTransfer = 2;
        vm.prank(seller);
        album.safeTransferFrom(seller, address(mal), tokenToTransfer, 1, "");
        vm.prank(address(mal));
        mal.listAndCancel(address(album), tokenToTransfer, STICKER_PRICE);
        KickMintMarketplace.Listing memory listing = marketplace.getListing(1);
        assertEq(uint8(listing.status), uint8(KickMintMarketplace.ListingStatus.Active));
    }

    // ── PENTEST 3: Reject non-KickMint album listing ─────────────────
    function test_ListNonKickMintAlbumReverts() public {
        vm.expectRevert("Not a KickMint album");
        marketplace.listSticker(address(1), 1, STICKER_PRICE);
    }

    // ── PENTEST 4: Buy nonexistent listing ───────────────────────────
    function test_BuyNonexistentListingReverts() public {
        vm.deal(buyer, STICKER_PRICE);
        vm.prank(buyer);
        vm.expectRevert();
        marketplace.buySticker{value: STICKER_PRICE}(999);
    }

    // ── PENTEST 5: Insufficient ETH on buy ───────────────────────────
    function test_InsufficientETHReverts() public {
        vm.deal(buyer, STICKER_PRICE - 1);
        vm.prank(buyer);
        vm.expectRevert();
        marketplace.buySticker{value: STICKER_PRICE - 1}(1);
    }

    // ── PENTEST 6: Double-buy reverts (already sold) ─────────────────
    function test_DoubleBuyReverts() public {
        vm.deal(buyer, STICKER_PRICE * 2);
        vm.prank(buyer);
        marketplace.buySticker{value: STICKER_PRICE}(1);
        vm.expectRevert();
        vm.prank(buyer);
        marketplace.buySticker{value: STICKER_PRICE}(1);
    }

    // ── PENTEST 7: Cancel by non-seller reverts ──────────────────────
    function test_CancelByNonSellerReverts() public {
        vm.expectRevert("Not the seller");
        vm.prank(attacker);
        marketplace.cancelListing(1);
    }

    // ── PENTEST 8: Cancel already sold listing reverts ───────────────
    function test_CancelSoldListingReverts() public {
        vm.deal(buyer, STICKER_PRICE);
        vm.prank(buyer);
        marketplace.buySticker{value: STICKER_PRICE}(1);
        vm.expectRevert();
        vm.prank(seller);
        marketplace.cancelListing(1);
    }

    // ── PENTEST 9: Fee calculation (2.5%) ────────────────────────────
    function test_FeeCalculation() public {
        vm.deal(buyer, STICKER_PRICE);
        vm.prank(buyer);
        marketplace.buySticker{value: STICKER_PRICE}(1);
        uint256 expectedFee = (STICKER_PRICE * 250) / 10000;
        vm.prank(owner);
        uint256 balanceBefore = address(owner).balance;
        marketplace.withdrawFees();
        uint256 balanceAfter = address(owner).balance;
        assertEq(balanceAfter - balanceBefore, expectedFee);
    }

    // ── PENTEST 10: Seller receives correct amount ───────────────────
    function test_SellerReceivesCorrectAmount() public {
        uint256 sellerBefore = address(seller).balance;
        vm.deal(buyer, STICKER_PRICE);
        vm.prank(buyer);
        marketplace.buySticker{value: STICKER_PRICE}(1);
        uint256 expectedSellerAmount = STICKER_PRICE - (STICKER_PRICE * 250) / 10000;
        uint256 sellerAfter = address(seller).balance;
        assertEq(sellerAfter - sellerBefore, expectedSellerAmount);
    }

    // ── PENTEST 11: Withdraw with no fees reverts ────────────────────
    function test_WithdrawNoFeesReverts() public {
        vm.expectRevert("No fees to withdraw");
        vm.prank(owner);
        marketplace.withdrawFees();
    }

    // ── PENTEST 12: Non-owner withdraw fees reverts ──────────────────
    function test_NonOwnerWithdrawFeesReverts() public {
        vm.expectRevert();
        vm.prank(attacker);
        marketplace.withdrawFees();
    }

    // ── PENTEST 13: List with zero price reverts ─────────────────────
    function test_ListWithZeroPriceReverts() public {
        vm.startPrank(seller);
        vm.expectRevert("Price must be > 0");
        marketplace.listSticker(address(album), 2, 0);
        vm.stopPrank();
    }

    // ── PENTEST 14: ETH overpayment refund ──────────────────────────
    function test_OverpaymentRefund() public {
        uint256 overpay = 0.2 ether;
        vm.deal(buyer, overpay);
        uint256 buyerBefore = buyer.balance;
        vm.prank(buyer);
        marketplace.buySticker{value: overpay}(1);
        uint256 buyerAfter = buyer.balance;
        assertEq(buyerBefore - buyerAfter, STICKER_PRICE);
    }

    // ── PENTEST 15: Cancel returns token to seller ───────────────────
    function test_CancelReturnsToken() public {
        // Find the tokenId that was listed
        KickMintMarketplace.Listing memory listing = marketplace.getListing(1);
        uint256 listedTokenId = listing.tokenId;
        uint256 sellerBalanceBefore = album.balanceOf(seller, listedTokenId);
        vm.prank(seller);
        marketplace.cancelListing(1);
        uint256 sellerBalanceAfter = album.balanceOf(seller, listedTokenId);
        assertEq(sellerBalanceAfter - sellerBalanceBefore, 1);
        assertEq(album.balanceOf(address(marketplace), listedTokenId), 0);
    }

    // ── PENTEST 16: Multiple listings same tokenId possible ──────────
    function testFuzz_MultipleListingsSameToken(uint256 price1, uint256 price2) public {
        price1 = bound(price1, 1, 100 ether);
        price2 = bound(price2, 1, 100 ether);
        vm.startPrank(seller);
        // Buy more packs to have at least 2 of tokenToList
        album.buyPack{value: PACK_PRICE}();
        album.buyPack{value: PACK_PRICE}();
        uint256 balBefore = album.balanceOf(seller, tokenToList);
        marketplace.listSticker(address(album), tokenToList, price1);
        vm.stopPrank();
        uint256 sellerTokenBal = album.balanceOf(seller, tokenToList);
        assertEq(sellerTokenBal, balBefore - 1, "Seller should have 1 fewer after 1 listing");
        KickMintMarketplace.Listing memory listing2 = marketplace.getListing(2);
        assertEq(uint8(listing2.status), uint8(KickMintMarketplace.ListingStatus.Active));
    }

    // ── PENTEST 17: Many listings gas test ───────────────────────────
    function test_ManyListingsGas() public {
        vm.startPrank(seller);
        // Buy enough packs to have many stickers
        for (uint256 i = 0; i < 20; i++) {
            album.buyPack{value: PACK_PRICE}();
        }
        uint256 count;
        for (uint256 tid = 1; tid <= uris.length && count < 50; tid++) {
            uint256 bal = album.balanceOf(seller, tid);
            for (uint256 j = 0; j < bal && count < 50; j++) {
                marketplace.listSticker(address(album), tid, STICKER_PRICE);
                count++;
            }
        }
        vm.stopPrank();
    }

    // ── PENTEST 18: Buy after cancel reverts ─────────────────────────
    function test_BuyAfterCancelReverts() public {
        vm.prank(seller);
        marketplace.cancelListing(1);
        vm.deal(buyer, STICKER_PRICE);
        vm.expectRevert();
        vm.prank(buyer);
        marketplace.buySticker{value: STICKER_PRICE}(1);
    }

    receive() external payable {}
}
