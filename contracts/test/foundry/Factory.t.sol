// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Test, console2} from "forge-std/Test.sol";
import {KickMintAlbumFactory} from "contracts/KickMintAlbumFactory.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";

contract FactoryTest is Test, ERC1155Holder {
    KickMintAlbumFactory public factory;
    address public creator = address(0xCAFE);
    address public attacker = address(0xDEAD);

    string[] uris = ["ipfs://Qm1", "ipfs://Qm2"];
    uint256 packPrice = 0.01 ether;
    uint256 stickersPerPack = 2;
    uint256[] weights = [50, 50];

    function setUp() public {
        vm.startPrank(creator);
        factory = new KickMintAlbumFactory();
        vm.stopPrank();
    }

    // ── PENTEST 1: Anybody can create an album ───────────────────────
    function test_AnybodyCanCreateAlbum() public {
        vm.prank(attacker);
        address albumAddr = factory.createAlbum("Rogue Album", uris, packPrice, stickersPerPack, weights);
        assertTrue(factory.isKickMintAlbum(albumAddr));
    }

    // ── PENTEST 2: AlbumCreated event emitted ────────────────────────
    function test_AlbumCreatedEvent() public {
        vm.expectEmit(false, false, false, true);
        emit KickMintAlbumFactory.AlbumCreated(address(0), address(0), "Test");
        factory.createAlbum("Test", uris, packPrice, stickersPerPack, weights);
    }

    // ── PENTEST 3: getAllAlbums returns all ──────────────────────────
    function test_GetAllAlbums() public {
        factory.createAlbum("A", uris, packPrice, stickersPerPack, weights);
        factory.createAlbum("B", uris, packPrice, stickersPerPack, weights);
        address[] memory all = factory.getAllAlbums();
        assertEq(all.length, 2);
    }

    // ── PENTEST 4: getAlbumsByCreator works ──────────────────────────
    function test_GetAlbumsByCreator() public {
        address creator2 = address(0xBEEF);
        vm.prank(creator2);
        factory.createAlbum("C", uris, packPrice, stickersPerPack, weights);
        address[] memory c1 = factory.getAlbumsByCreator(creator);
        assertEq(c1.length, 0);
        address[] memory c2 = factory.getAlbumsByCreator(creator2);
        assertEq(c2.length, 1);
    }

    // ── PENTEST 5: isKickMintAlbum rejects random addresses ──────────
    function test_IsKickMintAlbumRejectsRandom() public {
        assertFalse(factory.isKickMintAlbum(address(0x1234)));
        assertFalse(factory.isKickMintAlbum(address(factory)));
    }

    // ── PENTEST 6: Album address determinism ─────────────────────────
    function test_AlbumDeterminism() public {
        uint256 countBefore = factory.getAllAlbums().length;
        address a1 = factory.createAlbum("X", uris, packPrice, stickersPerPack, weights);
        vm.prank(attacker);
        address a2 = factory.createAlbum("X", uris, packPrice, stickersPerPack, weights);
        assertNotEq(a1, a2, "Different creators must get different addresses");
        assertEq(factory.getAllAlbums().length, countBefore + 2);
    }

    // ── PENTEST 7: Factory state persists ────────────────────────────
    function test_FactoryStatePersists() public {
        assertEq(factory.getAllAlbums().length, 0);
        factory.createAlbum("A", uris, packPrice, stickersPerPack, weights);
        assertEq(factory.getAllAlbums().length, 1);
    }

    // ── PENTEST 8: Empty URIs revert ─────────────────────────────────
    function test_CreateAlbumEmptyUrisReverts() public {
        string[] memory empty;
        vm.expectRevert("At least one sticker URI required");
        factory.createAlbum("X", empty, packPrice, stickersPerPack, weights);
    }

    // ── PENTEST 9: Album address is deterministic ────────────────────
    function test_AlbumAddressIsValid() public {
        address deployed = factory.createAlbum("Y", uris, packPrice, stickersPerPack, weights);
        assertTrue(factory.isKickMintAlbum(deployed));
        assertTrue(deployed != address(0));
    }

    // ── PENTEST 10: Multiple creators don't interfere ────────────────
    function test_MultipleCreators() public {
        address c1 = address(0x1111);
        address c2 = address(0x2222);
        vm.prank(c1);
        address a1 = factory.createAlbum("C1", uris, packPrice, stickersPerPack, weights);
        vm.prank(c2);
        address a2 = factory.createAlbum("C2", uris, packPrice, stickersPerPack, weights);
        assertNotEq(a1, a2);
        assertEq(factory.getAlbumsByCreator(c1).length, 1);
        assertEq(factory.getAlbumsByCreator(c2).length, 1);
        assertEq(factory.getAllAlbums().length, 2);
    }

    // ── PENTEST 11: Deployed album is a KickMint album ───────────────
    function test_DeployedAlbumIsKickMint() public {
        address albumAddr = factory.createAlbum("Z", uris, packPrice, stickersPerPack, weights);
        assertTrue(factory.isKickMintAlbum(albumAddr));
    }

    // ── PENTEST 12: Factory starts empty ─────────────────────────────
    function test_FactoryStartsEmpty() public {
        assertEq(factory.getAllAlbums().length, 0);
    }
}
