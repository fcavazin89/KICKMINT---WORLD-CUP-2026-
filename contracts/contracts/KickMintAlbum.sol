// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Supply.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title KickMintAlbum
 * @notice ERC-1155 NFT sticker album.
 *         Randomness uses block-based pseudo-random (keccak256).
 *         buyPack() resolves in a single transaction — no oracle needed.
 */
contract KickMintAlbum is ERC1155, Ownable, ERC1155Supply {

    uint256 public packPrice = 0.01 ether;
    uint256 private _nonce;
    mapping(uint256 => string) private _tokenURIs;

    event PackOpened(address indexed buyer, uint256[] stickerIds);

    constructor()
        ERC1155("ipfs://{id}.json")
        Ownable(msg.sender)
    {
        _tokenURIs[1]  = "ipfs://QmRfWoMbSEJkHpRKk2z4Wr14pxBaxnn5KH6uZtoPBP9KUr";
        _tokenURIs[2]  = "ipfs://QmRZyfb61DrN7fzrwmhngvUSRK9hYY5AARYRReSsjsESDW";
        _tokenURIs[3]  = "ipfs://QmZ18a2GEW4R3Xwr3iMQ2eAip5Dbxo8rgVnRRbLf2QcjZB";
        _tokenURIs[4]  = "ipfs://QmQGZ8HsAhCUzhCv42jGLHH6EouVdxJez7oHEtifnisHYF";
        _tokenURIs[5]  = "ipfs://QmcQbmcviKzZDGupJ24u1diq771TW6q7XB6bSEFu9ta3g6";
        _tokenURIs[6]  = "ipfs://QmQTgGioQtte1kho4K4ftjsPjy1B3HNTGfN4HQouwA23mq";
        _tokenURIs[7]  = "ipfs://QmaX84WJjtgALKjvoCwNxEA5GPibU9ghw8e68Rze2RLK59";
        _tokenURIs[8]  = "ipfs://QmSw8HphxiYjQ2b3qBQm5ckgZ2SRkxntoJYRFPsCTEgjGc";
        _tokenURIs[9]  = "ipfs://QmVvtMkb3Az9CDRYmDFQGSEWMBgxLGEQaVaK6z5e39eC1r";
        _tokenURIs[10] = "ipfs://QmNQ4FUb3nRmusMT4DXi5R5DjwkomNqB4dVKYCDmgRfhxL";
        _tokenURIs[11] = "ipfs://QmQ9DJPuJhC1dk7pe2naaLasTqk9PoSsDFrWpJb65zg5Cx";
        _tokenURIs[12] = "ipfs://QmciquMtV5vrdb2vDRu6p4chiK14Ms1Fxfxj8hLsxaVXMn";
        _tokenURIs[13] = "ipfs://QmbiS6yZStEwxYpoDMDJdU7ixp1ZYooFhxrZ9GSCkzJmmc";
        _tokenURIs[14] = "ipfs://QmTyMppn45StXHMj3DwEVdNZDXADXi7WV5jNyWCiifict2";
        _tokenURIs[15] = "ipfs://QmRyxt9eEyALd5aJ9H3vAZrdrxrjDgzeXMBE8DRn9ZTFQ3";
        _tokenURIs[16] = "ipfs://QmUuxDNLKNUxVFFvs2ZvAd5ouH52V88cEPbxBYpYuQMgea";
    }

    // ── Token URI ─────────────────────────────────────────────────────────
    function uri(uint256 tokenId) public view override returns (string memory) {
        string memory custom = _tokenURIs[tokenId];
        return bytes(custom).length > 0 ? custom : super.uri(tokenId);
    }

    function setTokenURI(uint256 tokenId, string memory newUri) external onlyOwner {
        _tokenURIs[tokenId] = newUri;
    }

    // ── Pack purchase — resolves immediately in same tx ───────────────────
    function buyPack() external payable {
        require(msg.value >= packPrice, "ETH insuficiente");

        uint256[] memory stickerIds = new uint256[](3);

        for (uint256 i = 0; i < 3; i++) {
            uint256 rand = uint256(
                keccak256(abi.encodePacked(
                    block.timestamp,
                    block.prevrandao,
                    msg.sender,
                    _nonce++,
                    i
                ))
            );

            uint256 chance = rand % 100;

            if      (chance < 70) stickerIds[i] = 1  + (rand % 8);  // Comum   1-8
            else if (chance < 90) stickerIds[i] = 9  + (rand % 4);  // Rara    9-12
            else if (chance < 98) stickerIds[i] = 13 + (rand % 3);  // Épica  13-15
            else                  stickerIds[i] = 16;                 // Lendária 16

            _mint(msg.sender, stickerIds[i], 1, "");
        }

        emit PackOpened(msg.sender, stickerIds);
    }

    // ── Owner controls ────────────────────────────────────────────────────
    function setPackPrice(uint256 newPrice) external onlyOwner {
        packPrice = newPrice;
    }

    function setBaseURI(string memory newUri) external onlyOwner {
        _setURI(newUri);
    }

    function withdraw() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }

    function balanceOfBatch(address[] memory accounts, uint256[] memory ids)
        public view override returns (uint256[] memory)
    {
        return super.balanceOfBatch(accounts, ids);
    }

    // ── ERC1155Supply override ────────────────────────────────────────────
    function _update(address from, address to, uint256[] memory ids, uint256[] memory values)
        internal override(ERC1155, ERC1155Supply)
    {
        super._update(from, to, ids, values);
    }
}
