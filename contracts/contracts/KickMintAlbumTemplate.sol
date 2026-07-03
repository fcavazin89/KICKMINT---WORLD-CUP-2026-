// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Supply.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title KickMintAlbumTemplate
 * @notice Parametrized ERC-1155 sticker album deployed by KickMintAlbumFactory.
 *         Accepts all album configuration in the constructor so that any Creator
 *         can deploy a custom album without modifying contract code.
 *
 * Inherits:
 *   - ERC1155         — token standard
 *   - ERC1155Supply   — totalSupply / exists helpers
 *   - Ownable         — owner-restricted controls (setPackPrice, withdraw)
 *   - ReentrancyGuard — protection on buyPack()
 */
contract KickMintAlbumTemplate is ERC1155, ERC1155Supply, Ownable, ReentrancyGuard {

    // ── State variables ───────────────────────────────────────────────────

    /// @notice Human-readable name of this album.
    string public albumName;

    /// @notice Price in wei required to buy one pack.
    uint256 public packPrice;

    /// @notice Number of sticker tokens minted per pack purchase.
    uint256 public stickersPerPack;

    /// @notice Rarity weight for each tier (must sum to 100).
    ///         e.g. [70, 20, 8, 2] — Common 70%, Rare 20%, Epic 8%, Legendary 2%
    uint256[] public rarityWeights;

    /// @notice IPFS URIs for each sticker; index 0 → tokenId 1.
    string[] private _stickerURIs;

    /// @notice Monotonically-increasing nonce used in pseudo-random generation.
    uint256 private _nonce;

    // ── Events ────────────────────────────────────────────────────────────

    /// @notice Emitted when a buyer opens a pack.
    /// @param buyer     Address that called buyPack().
    /// @param stickerIds Array of tokenIds minted in this pack.
    event PackOpened(address indexed buyer, uint256[] stickerIds);

    // ── Constructor ───────────────────────────────────────────────────────

    /**
     * @param name_           Human-readable album name.
     * @param stickerURIs_    Array of IPFS URIs (one per sticker token).
     * @param packPrice_      Price in wei for one pack (must be > 0).
     * @param stickersPerPack_ Number of stickers per pack (must be > 0).
     * @param rarityWeights_  Per-tier probability weights (must sum to 100).
     */
    constructor(
        string   memory name_,
        string[] memory stickerURIs_,
        uint256  packPrice_,
        uint256  stickersPerPack_,
        uint256[] memory rarityWeights_
    )
        ERC1155("")
        Ownable(msg.sender)
    {
        // --- Validations (Requirements 1.2 – 1.5) ---
        require(stickerURIs_.length > 0,   "At least one sticker URI required");
        require(stickersPerPack_ > 0,      "StickersPerPack must be > 0");
        require(packPrice_ > 0,            "PackPrice must be > 0");

        uint256 weightSum;
        for (uint256 i = 0; i < rarityWeights_.length; i++) {
            weightSum += rarityWeights_[i];
        }
        require(weightSum == 100, "RarityWeights must sum to 100");

        // --- Assign state ---
        albumName      = name_;
        packPrice      = packPrice_;
        stickersPerPack = stickersPerPack_;
        rarityWeights  = rarityWeights_;
        _stickerURIs   = stickerURIs_;
    }

    // ── Core functions ────────────────────────────────────────────────────

    /**
     * @notice Purchase a pack; mints stickersPerPack tokens to msg.sender.
     *         Protected by ReentrancyGuard (Requirement 10.1).
     *
     *         Randomness strategy: keccak256(block.timestamp, block.prevrandao,
     *         msg.sender, _nonce++, i) — same approach as the original contract.
     *
     *         Tier selection: accumulate rarityWeights until cumulative sum > roll
     *         (roll ∈ [0,99]).  Within a tier, stickers are distributed evenly.
     *         tokenId is clamped to [1, _stickerURIs.length].
     *
     *         Requirements: 1.6, 1.7
     */
    function buyPack() external payable nonReentrant {
        // Requirement 1.6 — must send enough ETH
        require(msg.value >= packPrice, "ETH insuficiente");

        uint256[] memory stickerIds = new uint256[](stickersPerPack);
        uint256 totalStickers = _stickerURIs.length;
        uint256 numTiers      = rarityWeights.length;
        uint256 tierSize      = totalStickers / numTiers;

        for (uint256 i = 0; i < stickersPerPack; i++) {
            // --- pseudo-random hash ---
            bytes32 hash = keccak256(
                abi.encodePacked(block.timestamp, block.prevrandao, msg.sender, _nonce++, i)
            );
            uint256 random = uint256(hash);
            uint256 roll   = random % 100; // [0, 99]

            // --- tier selection via accumulated weights ---
            uint256 tier        = 0;
            uint256 accumulated = 0;
            for (uint256 t = 0; t < numTiers; t++) {
                accumulated += rarityWeights[t];
                if (accumulated > roll) {
                    tier = t;
                    break;
                }
            }

            // --- tokenId within tier ---
            uint256 tokenId = tier * tierSize + (random % tierSize) + 1; // 1-indexed

            // --- clamp to valid range [1, totalStickers] ---
            if (tokenId < 1) {
                tokenId = 1;
            }
            if (tokenId > totalStickers) {
                tokenId = totalStickers;
            }

            stickerIds[i] = tokenId;
        }

        // --- mint all tokens ---
        for (uint256 i = 0; i < stickersPerPack; i++) {
            _mint(msg.sender, stickerIds[i], 1, "");
        }

        // Requirement 1.7 — emit event
        emit PackOpened(msg.sender, stickerIds);
    }

    /**
     * @notice Returns the IPFS URI for a given tokenId.
     *         tokenId is 1-indexed: uri(1) → _stickerURIs[0].
     *         (Requirement 1.8)
     */
    function uri(uint256 tokenId) public view override returns (string memory) {
        require(tokenId >= 1 && tokenId <= _stickerURIs.length, "Invalid tokenId");
        return _stickerURIs[tokenId - 1];
    }

    // ── Owner controls ────────────────────────────────────────────────────

    /**
     * @notice Updates the pack price. Restricted to owner (Requirement 1.10).
     */
    function setPackPrice(uint256 newPrice) external onlyOwner {
        require(newPrice > 0, "PackPrice must be > 0");
        packPrice = newPrice;
    }

    /**
     * @notice Withdraws contract balance to owner. Restricted to owner (Requirement 1.10).
     */
    function withdraw() external onlyOwner {
        uint256 balance = address(this).balance;
        require(balance > 0, "Nothing to withdraw");
        (bool ok, ) = payable(owner()).call{value: balance}("");
        require(ok, "Transfer failed");
    }

    // ── ERC1155Supply required override ──────────────────────────────────

    /**
     * @dev Resolves the diamond-inheritance conflict between ERC1155 and ERC1155Supply.
     */
    function _update(
        address from,
        address to,
        uint256[] memory ids,
        uint256[] memory values
    ) internal override(ERC1155, ERC1155Supply) {
        super._update(from, to, ids, values);
    }
}
