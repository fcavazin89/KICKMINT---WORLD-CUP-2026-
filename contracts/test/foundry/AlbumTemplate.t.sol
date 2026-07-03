// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Test, console2} from "forge-std/Test.sol";
import {KickMintAlbumTemplate} from "contracts/KickMintAlbumTemplate.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";

contract AlbumTemplateTest is Test, ERC1155Holder {
    KickMintAlbumTemplate public album;
    address public owner = address(0x1234);
    address public attacker = address(0xDEAD);
    address public user = address(0xBEEF);

    string[] uris = ["ipfs://Qm1", "ipfs://Qm2", "ipfs://Qm3"];
    uint256 packPrice = 0.01 ether;
    uint256 stickersPerPack = 3;
    uint256[] weights = [60, 30, 10];

    function setUp() public {
        vm.startPrank(owner);
        album = new KickMintAlbumTemplate("TestAlbum", uris, packPrice, stickersPerPack, weights);
        vm.stopPrank();
    }

    // ── PENTEST 1: Randomness collision (predictability) ──────────────
    function testFuzz_RandomnessCollision(uint256 seed) public {
        vm.assume(seed > 0 && seed < 1e6);
        vm.warp(seed);
        vm.roll(seed * 100);
        album.buyPack{value: packPrice}();
        for (uint256 i = 0; i < 10; i++) {
            address newBuyer = address(uint160(uint256(keccak256(abi.encode(seed, i, "buyer")))));
            vm.deal(newBuyer, packPrice);
            vm.startPrank(newBuyer);
            vm.warp(seed + i);
            vm.roll(seed * 100 + i);
            album.buyPack{value: packPrice}();
            vm.stopPrank();
        }
        assertEq(address(album).balance, packPrice * 11);
    }

    // ── PENTEST 2: TokenId range (no overflow / underflow) ───────────
    function testFuzz_TokenIdRangeViolation(uint256 maliciousSeed) public {
        vm.assume(maliciousSeed > 0);
        vm.warp(block.timestamp + 1);
        vm.roll(block.number + 1);
        album.buyPack{value: packPrice}();
        for (uint256 i = 1; i <= uris.length; i++) {
            uint256 bal = album.balanceOf(address(this), i);
            assertLe(bal, stickersPerPack, "Single tokenId should not exceed stickersPerPack");
        }
    }

    // ── PENTEST 3: Owner can setPackPrice to block buys ──────────────
    function test_OwnerCanMakesPackUnaffordable() public {
        vm.startPrank(owner);
        album.setPackPrice(1000 ether);
        vm.stopPrank();
        vm.expectRevert("ETH insuficiente");
        (bool ok, ) = user.call{value: 0.01 ether}(abi.encodeWithSelector(album.buyPack.selector));
        assertFalse(ok);
    }

    // ── PENTEST 4: Owner can drain contract (rug pull) ───────────────
    function test_OwnerCanDrainContract() public {
        album.buyPack{value: packPrice}();
        vm.startPrank(owner);
        uint256 balanceBefore = address(owner).balance;
        album.withdraw();
        uint256 balanceAfter = address(owner).balance;
        assertGt(balanceAfter, balanceBefore);
        vm.stopPrank();
        assertEq(address(album).balance, 0);
    }

    // ── PENTEST 5: Withdraw with no balance reverts ──────────────────
    function test_WithdrawWithNoBalanceReverts() public {
        vm.startPrank(owner);
        vm.expectRevert("Nothing to withdraw");
        album.withdraw();
        vm.stopPrank();
    }

    // ── PENTEST 6: Non-owner access control violations ───────────────
    function test_AccessControlViolation() public {
        vm.startPrank(attacker);
        vm.expectRevert();
        album.withdraw();
        vm.expectRevert();
        album.setPackPrice(0.001 ether);
        vm.stopPrank();
    }

    // ── PENTEST 7: Underpaid pack reverts ────────────────────────────
    function test_UnderpaidPackReverts() public {
        vm.expectRevert("ETH insuficiente");
        album.buyPack{value: packPrice - 1}();
    }

    // ── PENTEST 8: PackOpened event emitted ──────────────────────────
    function test_PackOpenedEventEmitted() public {
        vm.expectEmit(true, true, false, false);
        emit KickMintAlbumTemplate.PackOpened(address(this), new uint256[](0));
        album.buyPack{value: packPrice}();
    }

    // ── PENTEST 9: Multiple pack buys (no overflow) ──────────────────
    function test_MultiplePackBuys(uint8 count) public {
        count = uint8(bound(count, 1, 20));
        for (uint256 i = 0; i < count; i++) {
            vm.warp(block.timestamp + i);
            vm.roll(block.number + i);
            album.buyPack{value: packPrice}();
        }
        uint256 totalMinted;
        for (uint256 i = 1; i <= uris.length; i++) {
            totalMinted += album.totalSupply(i);
        }
        assertEq(totalMinted, uint256(stickersPerPack) * count);
    }

    // ── PENTEST 10: StickersPerPack minted exactly per call ──────────
    function test_StickersPerPackInvariant() public {
        album.buyPack{value: packPrice}();
        uint256 total;
        for (uint256 i = 1; i <= uris.length; i++) {
            total += album.balanceOf(address(this), i);
        }
        assertEq(total, stickersPerPack);
    }

    // ── PENTEST 11: Invalid tokenId URI reverts ──────────────────────
    function test_InvalidTokenIdURIReverts() public {
        vm.expectRevert("Invalid tokenId");
        album.uri(0);
        vm.expectRevert("Invalid tokenId");
        album.uri(uris.length + 1);
    }

    // ── PENTEST 12: Zero-price setPackPrice reverts ──────────────────
    function test_SetPackPriceZeroReverts() public {
        vm.startPrank(owner);
        vm.expectRevert("PackPrice must be > 0");
        album.setPackPrice(0);
        vm.stopPrank();
    }

    // ── PENTEST 13: Constructor edge cases ───────────────────────────
    function test_ConstructorEdgeCases() public {
        string[] memory emptyUris;
        vm.expectRevert("At least one sticker URI required");
        new KickMintAlbumTemplate("X", emptyUris, 1e15, 1, weights);

        uint256[] memory badWeights = new uint256[](3);
        badWeights[0] = 50;
        badWeights[1] = 30;
        badWeights[2] = 10;
        vm.expectRevert("RarityWeights must sum to 100");
        new KickMintAlbumTemplate("X", uris, 1e15, 1, badWeights);

        vm.expectRevert("StickersPerPack must be > 0");
        new KickMintAlbumTemplate("X", uris, 1e15, 0, weights);

        vm.expectRevert("PackPrice must be > 0");
        new KickMintAlbumTemplate("X", uris, 0, 1, weights);
    }

    // ── PENTEST 14: No front-running protection (by design) ──────────
    function test_NoFrontRunningProtection() public {
        album.buyPack{value: packPrice}();
        vm.deal(attacker, packPrice);
        vm.startPrank(attacker);
        album.buyPack{value: packPrice}();
        vm.stopPrank();
    }

    // ── PENTEST 15: Single-sticker album with high stickersPerPack ───
    function test_SingleStickerAlbum() public {
        string[] memory single = new string[](1);
        single[0] = "ipfs://QmSingle";
        uint256[] memory w = new uint256[](1);
        w[0] = 100;
        vm.startPrank(owner);
        KickMintAlbumTemplate singleAlbum = new KickMintAlbumTemplate("Single", single, 0.01 ether, 5, w);
        vm.stopPrank();
        for (uint256 i = 0; i < 10; i++) {
            singleAlbum.buyPack{value: 0.01 ether}();
        }
        assertEq(singleAlbum.balanceOf(address(this), 1), 50);
    }

    // ── PENTEST 16: Gas griefing via many buys ───────────────────────
    function test_GasGriefingManyBuys() public {
        for (uint256 i = 0; i < 100; i++) {
            vm.warp(block.timestamp + i);
            vm.roll(block.number + i);
            album.buyPack{value: packPrice}();
        }
        assertEq(address(album).balance, packPrice * 100);
    }

    receive() external payable {}
}
