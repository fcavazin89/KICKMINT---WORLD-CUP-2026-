// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC1155/IERC1155.sol";
import "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";

// ── External Interface ────────────────────────────────────────────────────────

interface IKickMintAlbumFactory {
    function isKickMintAlbum(address contractAddress) external view returns (bool);
}

// ── Marketplace Contract ──────────────────────────────────────────────────────

/**
 * @title KickMintMarketplace
 * @notice P2P marketplace with on-chain escrow for KickMint ERC-1155 stickers.
 *         Sellers list stickers (tokens are held in escrow), Purchasers buy them,
 *         and a 2.5% platform fee is accumulated for the owner to withdraw.
 *
 * Requirements: 6.1, 6.3
 */
contract KickMintMarketplace is Ownable, ReentrancyGuard, ERC1155Holder {

    // ── Types ─────────────────────────────────────────────────────────────────

    enum ListingStatus { Active, Sold, Cancelled }

    struct Listing {
        uint256       listingId;
        address       seller;
        address       albumContract;
        uint256       tokenId;
        uint256       price;
        ListingStatus status;
    }

    // ── State Variables ───────────────────────────────────────────────────────

    /// @notice Factory used to validate that only KickMint albums can be listed.
    IKickMintAlbumFactory public immutable albumFactory;

    /// @notice Platform fee in basis points (250 = 2.5%).
    uint256 public constant PLATFORM_FEE_BPS = 250;

    /// @dev Auto-incrementing listing ID counter; starts at 1 on first listing.
    uint256 private _nextListingId;

    /// @dev Platform fees accumulated from completed sales, available via withdrawFees().
    uint256 private _accumulatedFees;

    /// @dev Primary storage for all listings, keyed by listingId.
    mapping(uint256 => Listing) private _listings;

    /// @dev Index of listingIds associated with a given album contract.
    mapping(address => uint256[]) private _listingsByAlbum;

    /// @dev Index of listingIds associated with a given seller address.
    mapping(address => uint256[]) private _listingsBySeller;

    // ── Events ────────────────────────────────────────────────────────────────

    event Listed(
        uint256 indexed listingId,
        address indexed seller,
        address albumContract,
        uint256 tokenId,
        uint256 price
    );

    event Sold(
        uint256 indexed listingId,
        address indexed purchaser,
        uint256 price
    );

    event Cancelled(uint256 indexed listingId);

    // ── Constructor ───────────────────────────────────────────────────────────

    /**
     * @param albumFactory_ Address of the deployed KickMintAlbumFactory contract.
     */
    constructor(address albumFactory_) Ownable(msg.sender) {
        require(albumFactory_ != address(0), "Invalid factory address");
        albumFactory = IKickMintAlbumFactory(albumFactory_);
    }

    // ── Seller Functions ──────────────────────────────────────────────────────

    /**
     * @notice List a sticker for sale. The token is transferred from the Seller
     *         into this contract as escrow. Caller must have called
     *         `setApprovalForAll(address(this), true)` on the album contract first.
     * @param albumContract ERC-1155 album contract (must be a KickMint album).
     * @param tokenId       Token ID of the sticker to list.
     * @param price         Sale price in wei.
     * @return listingId    The unique ID assigned to this listing.
     */
    function listSticker(
        address albumContract,
        uint256 tokenId,
        uint256 price
    ) external nonReentrant returns (uint256 listingId) {
        require(albumFactory.isKickMintAlbum(albumContract), "Not a KickMint album");
        require(price > 0, "Price must be > 0");

        _nextListingId++;
        listingId = _nextListingId;

        _listings[listingId] = Listing({
            listingId:     listingId,
            seller:        msg.sender,
            albumContract: albumContract,
            tokenId:       tokenId,
            price:         price,
            status:        ListingStatus.Active
        });

        _listingsByAlbum[albumContract].push(listingId);
        _listingsBySeller[msg.sender].push(listingId);

        IERC1155(albumContract).safeTransferFrom(msg.sender, address(this), tokenId, 1, "");

        emit Listed(listingId, msg.sender, albumContract, tokenId, price);
    }

    // ── Purchaser Functions ───────────────────────────────────────────────────

    /**
     * @notice Buy a listed sticker. Send exactly `listing.price` wei.
     *         The token is transferred from escrow to the Purchaser and ETH is
     *         split between the Seller (97.5%) and the platform (2.5%).
     * @param listingId ID of the listing to purchase.
     */
    function buySticker(uint256 listingId) external payable nonReentrant {
        Listing storage listing = _listings[listingId];
        require(listing.status == ListingStatus.Active, "Listing not active");
        require(msg.value >= listing.price, "Insufficient ETH");

        // Verify token still in escrow
        require(
            IERC1155(listing.albumContract).balanceOf(address(this), listing.tokenId) >= 1,
            "Escrow token missing"
        );

        // Mark as sold BEFORE transfers (checks-effects-interactions)
        listing.status = ListingStatus.Sold;

        // Calculate fee split
        uint256 fee = (listing.price * PLATFORM_FEE_BPS) / 10000;
        uint256 sellerAmount = listing.price - fee;
        _accumulatedFees += fee;

        // Transfer token from escrow to purchaser
        IERC1155(listing.albumContract).safeTransferFrom(
            address(this), msg.sender, listing.tokenId, 1, ""
        );

        // Pay seller
        (bool ok, ) = payable(listing.seller).call{value: sellerAmount}("");
        require(ok, "Seller payment failed");

        // Refund excess ETH if sent more than price
        uint256 excess = msg.value - listing.price;
        if (excess > 0) {
            (bool refundOk, ) = payable(msg.sender).call{value: excess}("");
            require(refundOk, "Refund failed");
        }

        emit Sold(listingId, msg.sender, listing.price);
    }

    // ── Seller Cancellation ───────────────────────────────────────────────────

    /**
     * @notice Cancel an active listing and reclaim the escrowed token.
     *         Only the original Seller may cancel.
     * @param listingId ID of the listing to cancel.
     */
    function cancelListing(uint256 listingId) external nonReentrant {
        Listing storage listing = _listings[listingId];
        require(listing.status == ListingStatus.Active, "Listing not active");
        require(msg.sender == listing.seller, "Not the seller");

        // Mark as cancelled BEFORE transfer (checks-effects-interactions)
        listing.status = ListingStatus.Cancelled;

        // Return token from escrow to seller
        IERC1155(listing.albumContract).safeTransferFrom(
            address(this), listing.seller, listing.tokenId, 1, ""
        );

        emit Cancelled(listingId);
    }

    // ── Owner Functions ───────────────────────────────────────────────────────

    /**
     * @notice Withdraw accumulated platform fees to the contract owner.
     */
    function withdrawFees() external onlyOwner {
        uint256 amount = _accumulatedFees;
        require(amount > 0, "No fees to withdraw");
        _accumulatedFees = 0;
        (bool ok, ) = payable(owner()).call{value: amount}("");
        require(ok, "Transfer failed");
    }

    // ── View Functions ────────────────────────────────────────────────────────

    /**
     * @notice Return all Active listings for a given album contract.
     * @param albumContract The album contract address to filter by.
     */
    function getListingsByAlbum(address albumContract)
        external
        view
        returns (Listing[] memory)
    {
        uint256[] memory listingIds = _listingsByAlbum[albumContract];
        uint256 count = 0;
        for (uint256 i = 0; i < listingIds.length; i++) {
            if (_listings[listingIds[i]].status == ListingStatus.Active) {
                count++;
            }
        }
        Listing[] memory active = new Listing[](count);
        uint256 idx = 0;
        for (uint256 i = 0; i < listingIds.length; i++) {
            if (_listings[listingIds[i]].status == ListingStatus.Active) {
                active[idx] = _listings[listingIds[i]];
                idx++;
            }
        }
        return active;
    }

    /**
     * @notice Return all Active listings created by a given seller.
     * @param seller The seller address to filter by.
     */
    function getListingsBySeller(address seller)
        external
        view
        returns (Listing[] memory)
    {
        uint256[] memory listingIds = _listingsBySeller[seller];
        uint256 count = 0;
        for (uint256 i = 0; i < listingIds.length; i++) {
            if (_listings[listingIds[i]].status == ListingStatus.Active) {
                count++;
            }
        }
        Listing[] memory active = new Listing[](count);
        uint256 idx = 0;
        for (uint256 i = 0; i < listingIds.length; i++) {
            if (_listings[listingIds[i]].status == ListingStatus.Active) {
                active[idx] = _listings[listingIds[i]];
                idx++;
            }
        }
        return active;
    }

    /**
     * @notice Return the full Listing data for a given listingId.
     * @param listingId The listing ID to look up.
     */
    function getListing(uint256 listingId)
        external
        view
        returns (Listing memory)
    {
        require(listingId > 0 && listingId <= _nextListingId, "Listing does not exist");
        return _listings[listingId];
    }
}
