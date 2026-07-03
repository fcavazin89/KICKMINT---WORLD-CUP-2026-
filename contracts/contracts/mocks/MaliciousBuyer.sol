// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";

interface IMarketplace {
    function buySticker(uint256 listingId) external payable;
    function cancelListing(uint256 listingId) external;
    function listSticker(address albumContract, uint256 tokenId, uint256 price) external returns (uint256);
}

interface IERC1155Mint {
    function setApprovalForAll(address operator, bool approved) external;
}

contract MaliciousBuyer is ERC1155Holder {
    IMarketplace public marketplace;

    constructor(address marketplace_) {
        marketplace = IMarketplace(marketplace_);
    }

    function attack(uint256 price, uint256 listingId) external payable {
        marketplace.buySticker{value: msg.value}(listingId);
    }

    function onERC1155Received(address, address, uint256, uint256, bytes memory) public virtual override returns (bytes4) {
        try marketplace.buySticker{value: 0}(1) {} catch {}
        return this.onERC1155Received.selector;
    }
}

contract MaliciousCanceller is ERC1155Holder {
    IMarketplace public marketplace;

    constructor(address marketplace_) {
        marketplace = IMarketplace(marketplace_);
    }

    function listAndCancel(address album, uint256 tokenId, uint256 price) external {
        IERC1155Mint(album).setApprovalForAll(address(marketplace), true);
        marketplace.listSticker(album, tokenId, price);
    }

    function onERC1155Received(address, address, uint256, uint256, bytes memory) public virtual override returns (bytes4) {
        try marketplace.cancelListing(1) {} catch {}
        return this.onERC1155Received.selector;
    }
}
