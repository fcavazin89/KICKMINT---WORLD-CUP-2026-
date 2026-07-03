pragma solidity ^0.8.27;

import {KickMintAlbumFactory} from "contracts/KickMintAlbumFactory.sol";
import {KickMintMarketplace} from "contracts/KickMintMarketplace.sol";
import {KickMintAlbumTemplate} from "contracts/KickMintAlbumTemplate.sol";

contract DeployHelper {
    KickMintAlbumFactory public factory;
    KickMintMarketplace public marketplace;

    function deployAll() external returns (KickMintAlbumFactory, KickMintMarketplace) {
        factory = new KickMintAlbumFactory();
        marketplace = new KickMintMarketplace(address(factory));
        return (factory, marketplace);
    }

    function createAlbum(
        string memory name,
        string[] memory uris,
        uint256 packPrice,
        uint256 stickersPerPack,
        uint256[] memory weights
    ) external returns (KickMintAlbumTemplate) {
        address albumAddr = factory.createAlbum(name, uris, packPrice, stickersPerPack, weights);
        return KickMintAlbumTemplate(albumAddr);
    }

    function buyPack(address album, uint256 price) external payable {
        KickMintAlbumTemplate(album).buyPack{value: msg.value}();
    }
}
