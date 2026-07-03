// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Test, console2} from "forge-std/Test.sol";
import {KickMintAlbumFactory} from "contracts/KickMintAlbumFactory.sol";
import {KickMintMarketplace} from "contracts/KickMintMarketplace.sol";
import {KickMintAlbumTemplate} from "contracts/KickMintAlbumTemplate.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";

contract ReentrancyAttacker {
    KickMintMarketplace public market;
    bool public doReenter = true;

    constructor(address _market) {
        market = KickMintMarketplace(_market);
    }

    function setReenter(bool _do) external { doReenter = _do; }

    function attack(uint256 listingId) external payable {
        market.buySticker{value: msg.value}(listingId);
    }

    function onERC1155Received(address, address, uint256, uint256, bytes memory) external returns (bytes4) {
        if (doReenter) {
            try market.buySticker{value: 0}(1) {} catch {}
        }
        return 0xf23a6e61;
    }

    receive() external payable {}
}

contract Pentaest is Test, ERC1155Holder {
    KickMintAlbumFactory public factory;
    KickMintMarketplace public marketplace;
    KickMintAlbumTemplate public album;

    address public owner = address(0x1234);
    address public seller = address(0xCAFE);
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

        vm.deal(seller, 100 ether);

        vm.startPrank(seller);
        address albumAddr = factory.createAlbum("Combo", uris, PACK_PRICE, 3, weights);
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

    // ── ATTACK 1: Cross-function reentrancy (list → cancel) ──────────
    function test_CrossFunctionReentrancy() public {
        // Find a token the seller owns (other than tokenToList if possible)
        uint256 ownedToken = tokenToList;
        for (uint256 i = 1; i <= uris.length; i++) {
            if (i != tokenToList && album.balanceOf(seller, i) > 0) {
                ownedToken = i;
                break;
            }
        }
        ReentrancyAttacker mal = new ReentrancyAttacker(address(marketplace));
        vm.prank(seller);
        album.safeTransferFrom(seller, address(mal), ownedToken, 1, "");
        // Approve marketplace to transfer from mal's album
        vm.prank(address(mal));
        album.setApprovalForAll(address(marketplace), true);
        vm.deal(address(mal), PACK_PRICE);
        vm.prank(address(mal));
        marketplace.listSticker(address(album), ownedToken, STICKER_PRICE);
        KickMintMarketplace.Listing memory listing = marketplace.getListing(1);
        assertEq(uint8(listing.status), uint8(KickMintMarketplace.ListingStatus.Active));
    }

    // ── ATTACK 2: Predictable randomness (MEV front-running) ─────────
    function test_PredictableRandomnessMEV() public {
        vm.warp(1000);
        vm.roll(100);
        address miner = address(0x000000000000000000000000000000000000bEEF);
        vm.deal(miner, PACK_PRICE);
        vm.prank(miner);
        album.buyPack{value: PACK_PRICE}();
        vm.warp(block.timestamp + 12);
        vm.roll(block.number + 1);
        vm.deal(miner, PACK_PRICE);
        vm.prank(miner);
        album.buyPack{value: PACK_PRICE}();
    }

    // ── ATTACK 3: DoS via many listings on same token ────────────────
    function test_DoSManyListings() public {
        vm.startPrank(seller);
        // Buy enough packs to have many stickers
        for (uint256 i = 0; i < 35; i++) {
            album.buyPack{value: PACK_PRICE}();
        }
        uint256 count;
        for (uint256 tid = 1; tid <= uris.length && count < 100; tid++) {
            uint256 bal = album.balanceOf(seller, tid);
            for (uint256 j = 0; j < bal && count < 100; j++) {
                marketplace.listSticker(address(album), tid, STICKER_PRICE);
                count++;
            }
        }
        vm.stopPrank();
        uint256 gasBefore = gasleft();
        marketplace.getListingsByAlbum(address(album));
        uint256 gasUsed = gasBefore - gasleft();
        assertLt(gasUsed, 500_000, "getListingsByAlbum gas too high");
    }

    // ── ATTACK 4: Fake (malicious) ERC1155 contract ──────────────────
    function test_MaliciousAlbumContract() public {
        MaliciousERC1155 malAlbum = new MaliciousERC1155();
        vm.expectRevert("Not a KickMint album");
        vm.prank(seller);
        marketplace.listSticker(address(malAlbum), 1, STICKER_PRICE);
    }

    // ── ATTACK 5: Self-destruct forces ETH into contract ─────────────
    function test_SelfDestructForcesETHAcceptance() public {
        SelfDestructor sd = new SelfDestructor();
        vm.deal(address(sd), 1 ether);
        sd.destroy(payable(address(album)));
        assertGt(address(album).balance, 0);
        vm.prank(seller);
        album.withdraw();
    }

    // ── ATTACK 6: Approval not revoked after cancel ──────────────────
    function test_ApprovalNotRevokedAfterCancel() public {
        vm.prank(seller);
        marketplace.cancelListing(1);
        bool approved = album.isApprovedForAll(seller, address(marketplace));
        assertTrue(approved, "Approval remains (not revoked by design)");
    }

    // ── ATTACK 7: Zero-address factory reverts ───────────────────────
    function test_ZeroAddressFactoryReverts() public {
        vm.expectRevert("Invalid factory address");
        new KickMintMarketplace(address(0));
    }

    // ── ATTACK 8: Excess ETH in buyPack spills over (no refund) ─────
    function test_ExcessETHRemaidsInContract() public {
        uint256 priorBalance = address(album).balance;
        uint256 overpay = 1 ether;
        vm.deal(address(this), overpay);
        album.buyPack{value: overpay}();
        assertEq(address(album).balance, priorBalance + overpay, "Excess ETH stays in contract");
    }

    // ── ATTACK 9: StickersPerPack may exceed total unique stickers ───
    function test_StickersPerPackExceedsTotalStickers() public {
        string[] memory few = new string[](1);
        few[0] = "ipfs://QmFew";
        uint256[] memory w = new uint256[](1);
        w[0] = 100;
        vm.startPrank(owner);
        KickMintAlbumTemplate fewAlbum = new KickMintAlbumTemplate("Few", few, PACK_PRICE, 10, w);
        vm.stopPrank();
        fewAlbum.buyPack{value: PACK_PRICE}();
        assertEq(fewAlbum.balanceOf(address(this), 1), 10);
    }

    receive() external payable {}
}

contract MaliciousERC1155 {
    function balanceOf(address, uint256) external pure returns (uint256) { return 100; }
    function safeTransferFrom(address, address, uint256, uint256, bytes calldata) external pure { revert("hacked"); }
    function setApprovalForAll(address, bool) external pure {}
    function isApprovedForAll(address, address) external pure returns (bool) { return true; }
}

contract SelfDestructor {
    function destroy(address payable target) external {
        selfdestruct(target);
    }
}
