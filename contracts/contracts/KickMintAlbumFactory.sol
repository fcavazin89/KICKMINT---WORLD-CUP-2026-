// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "./KickMintAlbumTemplate.sol";

/**
 * @title KickMintAlbumFactory
 * @notice Permissionless factory for deploying KickMintAlbumTemplate instances.
 *         Any address can call createAlbum — no ownership restriction on the Factory itself.
 *         Keeps a private registry so that isKickMintAlbum cannot be manipulated externally.
 *
 * Requirements: 2.1, 10.5
 */
contract KickMintAlbumFactory {

    // ── Storage ───────────────────────────────────────────────────────────

    /// @dev Private — only accessible through the isKickMintAlbum getter (Req 10.5)
    mapping(address => bool) private _isKickMintAlbum;

    /// @dev Private — maps creator address to the list of AlbumInstances they deployed
    mapping(address => address[]) private _albumsByCreator;

    /// @dev Private — flat list of every AlbumInstance ever deployed by this factory
    address[] private _allAlbums;

    // ── Types ─────────────────────────────────────────────────────────────

    struct AlbumInfo {
        address contractAddress;
        address creator;
        string  name;
    }

    // ── Events ────────────────────────────────────────────────────────────

    event AlbumCreated(
        address indexed creator,
        address indexed albumContract,
        string  name
    );

    // ── External Functions (stubs — logic implemented in tasks 3.2 and 3.3) ──

    /**
     * @notice Deploy a new KickMintAlbumTemplate and register it in the factory.
     * @param name            Human-readable album name.
     * @param stickerURIs     Array of IPFS URIs for each sticker (index 0 → tokenId 1).
     * @param packPrice       Price in wei for one pack purchase.
     * @param stickersPerPack Number of stickers minted per buyPack() call.
     * @param rarityWeights   Probability weights per rarity tier; must sum to exactly 100.
     * @return albumContract  Address of the newly deployed AlbumInstance.
     *
     * Requirements: 2.1, 2.2, 2.3
     */
    function createAlbum(
        string   calldata name,
        string[] calldata stickerURIs,
        uint256  packPrice,
        uint256  stickersPerPack,
        uint256[] calldata rarityWeights
    ) external returns (address albumContract) {
        // 1. Deploy a new AlbumTemplate — constructor validates all parameters
        KickMintAlbumTemplate album = new KickMintAlbumTemplate(
            name,
            stickerURIs,
            packPrice,
            stickersPerPack,
            rarityWeights
        );

        // 2. Transfer ownership of the album to the caller (Creator)
        //    The factory currently owns it (msg.sender inside the constructor above
        //    is this factory contract), so we hand it off immediately.
        album.transferOwnership(msg.sender);

        // 3. Register the new album in the private registry
        address addr = address(album);
        _isKickMintAlbum[addr] = true;
        _albumsByCreator[msg.sender].push(addr);
        _allAlbums.push(addr);

        // 4. Emit the AlbumCreated event (Requirement 2.3)
        emit AlbumCreated(msg.sender, addr, name);

        // 5. Return the album contract address
        return addr;
    }

    /**
     * @notice Return all AlbumInstances deployed by a specific creator.
     * @param creator  The creator's wallet address.
     * @return         Array of AlbumInstance contract addresses.
     *
     * Requirements: 2.4
     */
    function getAlbumsByCreator(address creator)
        external
        view
        returns (address[] memory)
    {
        return _albumsByCreator[creator];
    }

    /**
     * @notice Return all AlbumInstances ever deployed by this factory.
     * @return  Array of all AlbumInstance contract addresses.
     *
     * Requirements: 2.5
     */
    function getAllAlbums()
        external
        view
        returns (address[] memory)
    {
        return _allAlbums;
    }

    /**
     * @notice Check whether an address was deployed by this factory.
     * @param contractAddress  The address to verify.
     * @return                 True if and only if the address is a registered AlbumInstance.
     *
     * Requirements: 2.6, 10.5
     */
    function isKickMintAlbum(address contractAddress)
        external
        view
        returns (bool)
    {
        return _isKickMintAlbum[contractAddress];
    }
}
