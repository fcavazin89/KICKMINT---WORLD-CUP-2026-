# Design Document — Album Creator Marketplace

## Overview

O Album Creator Marketplace estende o KickMint com três capacidades novas: (1) qualquer usuário pode fazer o deploy de um álbum ERC-1155 parametrizado via Factory Pattern; (2) um marketplace P2P com escrow on-chain permite negociar figurinhas individualmente; (3) um painel `/creator` no frontend expõe essas operações sem necessidade de conhecimento técnico.

A arquitetura mantém compatibilidade total com o contrato e o backend existentes, adicionando dois novos contratos Solidity, uma rota Next.js, sub-abas no componente `Mercado` e novos endpoints no backend Express/Tableland.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (Next.js)                    │
│  /creator  ──────────────────── CreatorPanel                │
│  / (tab "mercado")  ─────────── MercadoTab + P2PSubTab      │
│  wagmi / viem / RainbowKit ─── contract hooks               │
└────────────────────┬────────────────────┬───────────────────┘
                     │ RPC (Sepolia)       │ REST
        ┌────────────▼──────────┐  ┌──────▼───────────────────┐
        │   Blockchain Sepolia   │  │  Backend (Express/Node)   │
        │                       │  │  /api/albums              │
        │  KickMintAlbumFactory ◄──►  /api/listings            │
        │  KickMintAlbumTemplate│  │  event listeners          │
        │  KickMintMarketplace  │  │  Tableland SDK (write)    │
        └───────────────────────┘  └──────────┬────────────────┘
                                              │ SQL (Tableland)
                                   ┌──────────▼────────────────┐
                                   │  Tableland (Sepolia)       │
                                   │  kickmint_albums_{chainId} │
                                   │  kickmint_listings_{chainId}│
                                   └───────────────────────────┘
                     │ IPFS upload
        ┌────────────▼──────────┐
        │  Pinata (IPFS pinning) │
        │  JWT-authenticated API │
        └───────────────────────┘
```

---

## Components and Interfaces

### Smart Contracts

#### 1. KickMintAlbumTemplate

Refatoração do `KickMintAlbum.sol` existente para aceitar parâmetros no construtor.


**Interface Solidity:**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Supply.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract KickMintAlbumTemplate is ERC1155, ERC1155Supply, Ownable, ReentrancyGuard {

    string  public albumName;
    uint256 public packPrice;
    uint256 public stickersPerPack;
    uint256[] public rarityWeights;       // ex: [70, 20, 8, 2] soma = 100
    string[]  private _stickerURIs;
    uint256   private _nonce;

    event PackOpened(address indexed buyer, uint256[] stickerIds);

    constructor(
        string   memory name_,
        string[] memory stickerURIs_,
        uint256  packPrice_,
        uint256  stickersPerPack_,
        uint256[] memory rarityWeights_
    ) ERC1155("") Ownable(msg.sender);

    function buyPack() external payable nonReentrant;
    function uri(uint256 tokenId) public view override returns (string memory);
    function setPackPrice(uint256 newPrice) external onlyOwner;
    function withdraw() external onlyOwner;
}
```

**Lógica de randomness:** mantém `keccak256(block.timestamp, block.prevrandao, msg.sender, _nonce++, i)` — mesma estratégia do contrato atual. `rarityWeights` define os buckets de seleção: acumula os pesos em ordem e seleciona o tokenId correspondente ao tier sorteado.

**Seleção de tokenId por tier:** cada tier mapeia para um range contíguo de tokenIds. O range é derivado da posição do tier no array e do número de URIs por tier (equiprobável dentro do tier).


---

#### 2. KickMintAlbumFactory

**Interface Solidity:**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

contract KickMintAlbumFactory {

    struct AlbumInfo {
        address contractAddress;
        address creator;
        string  name;
    }

    // Private — not manipulable externally
    mapping(address => bool)    private _isKickMintAlbum;
    mapping(address => address[]) private _albumsByCreator;
    address[]                   private _allAlbums;

    event AlbumCreated(
        address indexed creator,
        address indexed albumContract,
        string  name
    );

    function createAlbum(
        string   calldata name,
        string[] calldata stickerURIs,
        uint256  packPrice,
        uint256  stickersPerPack,
        uint256[] calldata rarityWeights
    ) external returns (address albumContract);

    function getAlbumsByCreator(address creator)
        external view returns (address[] memory);

    function getAllAlbums()
        external view returns (address[] memory);

    function isKickMintAlbum(address contractAddress)
        external view returns (bool);
}
```

**Nota de design:** `createAlbum` faz `new KickMintAlbumTemplate(...)` e transfere o ownership do álbum para `msg.sender` via `Ownable.transferOwnership`. O Factory retém apenas o registro de endereços.


---

#### 3. KickMintMarketplace

**Interface Solidity:**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract KickMintMarketplace is Ownable, ReentrancyGuard {

    enum ListingStatus { Active, Sold, Cancelled }

    struct Listing {
        uint256       listingId;
        address       seller;
        address       albumContract;
        uint256       tokenId;
        uint256       price;
        ListingStatus status;
    }

    IKickMintAlbumFactory public immutable albumFactory;
    uint256 public constant PLATFORM_FEE_BPS = 250; // 2.5%

    uint256 private _nextListingId;
    mapping(uint256 => Listing) private _listings;
    mapping(address => uint256[]) private _listingsByAlbum;
    mapping(address => uint256[]) private _listingsBySeller;
    uint256 private _accumulatedFees;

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

    constructor(address albumFactory_) Ownable(msg.sender);

    function listSticker(
        address albumContract,
        uint256 tokenId,
        uint256 price
    ) external returns (uint256 listingId);

    function buySticker(uint256 listingId)
        external payable nonReentrant;

    function cancelListing(uint256 listingId)
        external nonReentrant;

    function withdrawFees() external onlyOwner;

    function getListingsByAlbum(address albumContract)
        external view returns (Listing[] memory);

    function getListingsBySeller(address seller)
        external view returns (Listing[] memory);

    function getListing(uint256 listingId)
        external view returns (Listing memory);
}

interface IKickMintAlbumFactory {
    function isKickMintAlbum(address) external view returns (bool);
}
```

**Fee split:** `sellerAmount = price * (10000 - PLATFORM_FEE_BPS) / 10000`. Integer division trunca para baixo — fee real pode ser ligeiramente menor que 2.5% em valores pequenos, aceito por design.

**Escrow flow:**
1. `listSticker` — Seller aprova o Marketplace via `setApprovalForAll`, depois chama `listSticker`; o contrato chama `safeTransferFrom(seller, address(this), tokenId, 1, "")`.
2. `buySticker` — verifica `status == Active`, transfere token de `address(this)` para Purchaser, envia ETH ao Seller, acumula fee.
3. `cancelListing` — verifica `msg.sender == listing.seller`, transfere token de volta ao Seller, marca `Cancelled`.


---

## Frontend Components

### Frontend Components

#### Rota `/creator` — CreatorPanel

**Arquivo:** `frontend/app/creator/page.tsx`

**Responsabilidades:**
- Exigir carteira conectada (RainbowKit `ConnectButton`) antes de exibir o formulário
- Formulário com campos: `albumName`, `stickerImages[]` (upload múltiplo), `packPrice` (ETH), `stickersPerPack`, `rarityTiers[]` (ex: 4 tiers com pesos somando 100)
- Upload de imagens para Pinata: `POST https://api.pinata.cloud/pinning/pinFileToIPFS` com header `Authorization: Bearer <PINATA_JWT>`
- Após uploads, montar array `stickerURIs: string[]` com as URIs `ipfs://<CID>`
- Invocar `createAlbum` no AlbumFactory via `useWriteContract` (wagmi)
- Exibir estado de loading durante cada upload e durante a transação
- Exibir endereço do álbum criado com link para Sepolia Etherscan após confirmação
- Listar álbuns criados pelo Creator via `GET /api/albums/:creatorAddress`

**Validações client-side:**
- `albumName`: não vazio
- `stickerImages`: ≥ 1 imagem; cada arquivo ≤ 5 MB; somente PNG/JPEG/GIF
- `packPrice`: > 0
- `stickersPerPack`: inteiro ≥ 1
- `rarityTiers`: soma exatamente 100

**Componentes internos:**
```
CreatorPanel
  ├── WalletGate          — mostra ConnectButton se desconectado
  ├── AlbumForm
  │     ├── StickerUploader   — upload múltiplo com preview e validação
  │     ├── RarityTierEditor  — N campos numéricos com soma em tempo real
  │     └── DeployButton      — desabilitado se formulário inválido
  ├── DeployStatus        — spinner + hash da tx + link Etherscan
  └── CreatorAlbumList    — álbuns existentes do Creator
```


---

#### Aba "Mercado" — MercadoTab com sub-abas

**Arquivo:** `frontend/app/page.tsx` (modificação) + `frontend/components/MercadoTab.tsx`

O componente `MercadoTab` substitui o conteúdo inline atual da aba `mercado` em `page.tsx`. Introduz duas sub-abas controladas por estado local:

```
MercadoTab
  ├── SubTabBar               — "Pacotes" | "Figurinhas P2P"
  ├── [sub="pacotes"]  ──── PackStore (componente atual)
  └── [sub="p2p"]      ──── P2PMarketplace
                                ├── ListingGrid        — cards de Listings Active
                                │     └── ListingCard  — figurinha, álbum, seller, preço, botões
                                └── ListStickerModal   — selecionar figurinha, definir preço, aprovar + listar
```

**P2PMarketplace — responsabilidades:**
- Busca `GET /api/listings?status=active` ao montar; refetch após qualquer tx confirmada
- Exibe `ListingCard` para cada listing com: imagem da figurinha (via `uri(tokenId)` do álbum), nome do álbum, endereço do Seller (truncado), preço em ETH
- Botão "Comprar" visível para todos; invoca `buySticker(listingId)` com `value = listing.price`
- Botão "Cancelar" visível apenas quando `address == listing.seller`; invoca `cancelListing(listingId)`
- Botão "Listar Figurinha" abre `ListStickerModal`

**ListStickerModal — responsabilidades:**
- Carrega todos os AlbumInstances KickMint via `GET /api/albums`
- Para cada álbum, chama `balanceOf(address, tokenId)` para cada tokenId do álbum
- Exibe somente figurinhas com `balance > 0`
- Campo de preço em ETH
- Fluxo: (1) `setApprovalForAll(marketplace, true)` se não aprovado → (2) `listSticker(albumContract, tokenId, priceWei)`
- Indicador de loading durante aprovação e durante listagem


---

#### Atualização de `frontend/config/web3.ts`

Adicionar exports para os novos contratos:

```typescript
// Lidos de contracts/deployments/sepolia.json após deploy
export const ALBUM_FACTORY_ADDRESS: `0x${string}` = "0x...";
export const MARKETPLACE_ADDRESS: `0x${string}` = "0x...";

export const ALBUM_FACTORY_ABI = [ /* createAlbum, getAlbumsByCreator, getAllAlbums, isKickMintAlbum, AlbumCreated event */ ] as const;

export const MARKETPLACE_ABI = [ /* listSticker, buySticker, cancelListing, withdrawFees, getListingsByAlbum, getListingsBySeller, Listed/Sold/Cancelled events */ ] as const;
```

---

## Data Models

### Tableland — `kickmint_albums_{chainId}`

```sql
CREATE TABLE kickmint_albums (
  id               integer  PRIMARY KEY,
  contract_address text     NOT NULL UNIQUE,
  creator_address  text     NOT NULL,
  name             text     NOT NULL DEFAULT '',
  pack_price       text     NOT NULL DEFAULT '0',  -- wei como string (bigint safe)
  stickers_per_pack integer NOT NULL DEFAULT 1,
  created_at       text     NOT NULL DEFAULT ''
);
```

### Tableland — `kickmint_listings_{chainId}`

```sql
CREATE TABLE kickmint_listings (
  id               integer  PRIMARY KEY,
  listing_id       integer  NOT NULL UNIQUE,
  seller_address   text     NOT NULL,
  album_contract   text     NOT NULL,
  token_id         integer  NOT NULL,
  price            text     NOT NULL DEFAULT '0',  -- wei como string
  status           text     NOT NULL DEFAULT 'active', -- active | sold | cancelled
  created_at       text     NOT NULL DEFAULT '',
  sold_at          text
);
```

### Solidity Storage

**KickMintAlbumTemplate:**
- `string albumName` — nome do álbum
- `uint256 packPrice` — preço em wei
- `uint256 stickersPerPack` — figurinhas por pacote
- `uint256[] rarityWeights` — pesos por tier (soma = 100)
- `string[] _stickerURIs` — URIs IPFS (índice 0 → tokenId 1)
- `uint256 _nonce` — contador de randomness

**KickMintAlbumFactory:**
- `mapping(address => bool) _isKickMintAlbum` — private
- `mapping(address => address[]) _albumsByCreator` — private
- `address[] _allAlbums` — private

**KickMintMarketplace:**
- `mapping(uint256 => Listing) _listings` — private
- `mapping(address => uint256[]) _listingsByAlbum` — private
- `mapping(address => uint256[]) _listingsBySeller` — private
- `uint256 _nextListingId` — contador auto-incremento
- `uint256 _accumulatedFees` — fees acumuladas para `withdrawFees`


---

## Backend — Novos Endpoints e Listeners

### Adições a `backend/src/index.js`

**Novas tabelas Tableland:**

```javascript
const TABLES = {
  // ...existing...
  albums:   process.env.TABLELAND_ALBUMS_TABLE   || "",
  listings: process.env.TABLELAND_LISTINGS_TABLE || "",
};
```

**Endpoints:**

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/api/albums` | Todos os álbuns, ordem `created_at DESC` |
| `GET` | `/api/albums/:creatorAddress` | Álbuns por creator |
| `GET` | `/api/listings` | Listagens ativas; query params `albumContract`, `seller` |
| `GET` | `/api/listings/:listingId` | Detalhes de uma listagem |

**Event listeners (ethers.js):**

```javascript
// Escuta AlbumCreated no AlbumFactory
albumFactoryContract.on("AlbumCreated", async (creator, albumContract, name, event) => {
  const packPrice = await albumInstance.packPrice();
  const stickersPerPack = await albumInstance.stickersPerPack();
  await dbWrite.prepare(`INSERT INTO ${TABLES.albums} ...`).bind(...).run();
});

// Escuta Listed, Sold, Cancelled no Marketplace
marketplaceContract.on("Listed",    async (listingId, seller, albumContract, tokenId, price) => { /* INSERT */ });
marketplaceContract.on("Sold",      async (listingId, purchaser, price)  => { /* UPDATE status='sold' */ });
marketplaceContract.on("Cancelled", async (listingId) => { /* UPDATE status='cancelled' */ });
```

---

## Deploy e Configuração

### `contracts/scripts/deploy.ts`

```typescript
import { ethers } from "hardhat";
import { writeFileSync } from "fs";

async function main() {
  const Factory = await ethers.getContractFactory("KickMintAlbumFactory");
  const factory = await Factory.deploy();
  await factory.waitForDeployment();

  const Marketplace = await ethers.getContractFactory("KickMintMarketplace");
  const marketplace = await Marketplace.deploy(await factory.getAddress());
  await marketplace.waitForDeployment();

  const deployments = {
    albumFactory: await factory.getAddress(),
    marketplace:  await marketplace.getAddress(),
  };

  writeFileSync("deployments/sepolia.json", JSON.stringify(deployments, null, 2));
  console.log("Deployed:", deployments);
}
```

### `contracts/scripts/verify.ts`

```typescript
import { run } from "hardhat";
import deployments from "../deployments/sepolia.json";

async function main() {
  await run("verify:verify", { address: deployments.albumFactory, constructorArguments: [] });
  await run("verify:verify", { address: deployments.marketplace,  constructorArguments: [deployments.albumFactory] });
}
```


---

## Error Handling

| Camada | Situação | Tratamento |
|--------|----------|------------|
| Solidity | `rarityWeights` soma ≠ 100 | `revert("RarityWeights must sum to 100")` no constructor |
| Solidity | `stickerURIs` vazio | `revert("At least one sticker URI required")` |
| Solidity | `stickersPerPack == 0` | `revert("StickersPerPack must be > 0")` |
| Solidity | `packPrice == 0` | `revert("PackPrice must be > 0")` |
| Solidity | `buyPack` ETH insuficiente | `require(msg.value >= packPrice, "ETH insuficiente")` |
| Solidity | `listSticker` endereço não-KickMint | `revert("Not a KickMint album")` |
| Solidity | `buySticker` ETH insuficiente | `revert("Insufficient ETH")` |
| Solidity | `buySticker` listing não-Active | `revert("Listing not active")` |
| Solidity | `cancelListing` por não-Seller | `revert("Not the seller")` |
| Frontend | Upload Pinata falha (não-2xx) | Toast de erro; não avança no deploy |
| Frontend | Arquivo > 5MB / formato inválido | Rejeição client-side antes do upload |
| Frontend | Tx rejeitada pelo usuário | Toast com mensagem legível (padrão do PackOpener) |
| Frontend | Tx revertida on-chain | Parse da mensagem de revert do contrato |
| Backend | Tableland write falha | Log de erro; retry na próxima vez que o evento for emitido não é garantido — idempotência via `INSERT OR IGNORE` / `ON CONFLICT` |

---

## Correctness Properties

*Uma propriedade é uma característica ou comportamento que deve ser verdadeiro em todas as execuções válidas do sistema — essencialmente, uma declaração formal sobre o que o sistema deve fazer. Propriedades servem como ponte entre especificações legíveis por humanos e garantias de correção verificáveis por máquina.*

### Property 1: Constructor Parameter Round-Trip

*Para qualquer* tupla válida `(name, stickerURIs, packPrice > 0, stickersPerPack > 0, rarityWeights com soma = 100)`, fazer o deploy do `KickMintAlbumTemplate` e então ler `albumName`, `packPrice`, `stickersPerPack`, `rarityWeights` e `uri(i)` para cada i deve retornar exatamente os valores passados no construtor.

**Validates: Requirements 1.1, 1.8**

### Property 2: RarityWeights Inválidos Sempre Revertem

*Para qualquer* array `rarityWeights` cuja soma seja diferente de 100, o deploy do `KickMintAlbumTemplate` deve reverter com a mensagem exata `"RarityWeights must sum to 100"`.

**Validates: Requirements 1.2**

### Property 3: BuyPack Minta Exatamente stickersPerPack Tokens

*Para qualquer* `KickMintAlbumTemplate` válido com `stickersPerPack = N` e qualquer comprador enviando `msg.value >= packPrice`, a chamada `buyPack()` deve mintar exatamente `N` tokens ERC-1155 para o comprador e emitir `PackOpened` com um array de exatamente `N` tokenIds, todos dentro do range válido `[1, stickerURIs.length]`.

**Validates: Requirements 1.6, 1.7**

### Property 4: Controles de Owner São Exclusivos

*Para qualquer* endereço diferente do owner do `KickMintAlbumTemplate`, chamar `setPackPrice` ou `withdraw` deve reverter. Simetricamente, o owner sempre pode chamar essas funções com sucesso.

**Validates: Requirements 1.10**

### Property 5: Factory Registration Round-Trip

*Para qualquer* conjunto de parâmetros válidos de álbum e qualquer endereço creator, após chamar `createAlbum`, o endereço do álbum deployado deve aparecer em `getAlbumsByCreator(creator)`, em `getAllAlbums()`, e `isKickMintAlbum(albumAddress)` deve retornar `true`.

**Validates: Requirements 2.2, 2.4, 2.5, 2.6**

### Property 6: isKickMintAlbum Rejeita Endereços Arbitrários

*Para qualquer* endereço que não foi deployado pelo `KickMintAlbumFactory`, `isKickMintAlbum` deve retornar `false`. Em particular, endereços de contratos externos, EOAs e o próprio Factory devem retornar `false`.

**Validates: Requirements 2.6, 10.5**

### Property 7: Validação de Upload — Arquivos Inválidos São Rejeitados Antes do Upload

*Para qualquer* arquivo com tamanho superior a 5 MB ou com tipo MIME diferente de `image/png`, `image/jpeg` ou `image/gif`, o `StickerUploader` deve rejeitar o arquivo no lado cliente sem fazer qualquer requisição à API do Pinata.

**Validates: Requirements 3.4, 3.5**

### Property 8: API Albums Ordenação Descrescente

*Para qualquer* conjunto de N registros de álbuns com valores distintos de `created_at`, o endpoint `GET /api/albums` deve retorná-los em ordem decrescente de `created_at` sem exceções.

**Validates: Requirements 5.2**

### Property 9: API Albums por Creator Filtra Corretamente

*Para qualquer* `creatorAddress` e qualquer conjunto de álbuns (com vários creators), `GET /api/albums/:creatorAddress` deve retornar exatamente e somente os registros cujo `creator_address` é igual ao parâmetro, sem incluir álbuns de outros creators.

**Validates: Requirements 5.3**

### Property 10: listSticker Rejeita Contratos Não-KickMint

*Para qualquer* endereço de contrato que não foi registrado no `KickMintAlbumFactory`, chamar `listSticker(albumContract, tokenId, price)` no Marketplace deve reverter com `"Not a KickMint album"`.

**Validates: Requirements 6.2**

### Property 11: Listing Creation Round-Trip

*Para qualquer* Seller com uma figurinha válida em um álbum KickMint, após aprovar e chamar `listSticker(albumContract, tokenId, price)`, o contrato Marketplace deve: (1) deter o token em escrow (`balanceOf(marketplace, tokenId) += 1`); (2) armazenar uma Listing com `seller`, `albumContract`, `tokenId`, `price` e `status = Active` recuperável por `getListing(listingId)`.

**Validates: Requirements 6.3**

### Property 12: Fee Split Invariante

*Para qualquer* Listing com `price > 0` e qualquer Purchaser enviando exatamente `price` wei, após `buySticker` ser bem-sucedido, o incremento de saldo do Seller deve ser exatamente `price * (10000 - 250) / 10000` e o incremento de `_accumulatedFees` deve ser exatamente `price * 250 / 10000` (divisão inteira).

**Validates: Requirements 6.7**

### Property 13: cancelListing Acesso Exclusivo do Seller

*Para qualquer* Listing ativa e qualquer endereço diferente do `listing.seller`, chamar `cancelListing(listingId)` deve reverter com `"Not the seller"`. O Seller original sempre pode cancelar com sucesso, devolvendo o token.

**Validates: Requirements 6.9, 6.12**

### Property 14: Filtros de Listagens Retornam Apenas Active

*Para qualquer* conjunto de listagens com status `Active`, `Sold` e `Cancelled`, `getListingsByAlbum` e `getListingsBySeller` devem retornar exatamente e somente as listagens com `status = Active` para o filtro correspondente.

**Validates: Requirements 6.14, 6.15**

### Property 15: buySticker em Listing Não-Active Sempre Reverte

*Para qualquer* Listing com `status = Sold` ou `status = Cancelled`, chamar `buySticker(listingId)` deve reverter com `"Listing not active"`, independentemente do valor de ETH enviado.

**Validates: Requirements 10.3**

### Property 16: API Listings Filtragem Correta

*Para qualquer* conjunto de listagens com `status` variado e quaisquer parâmetros de query `albumContract` e/ou `seller`, `GET /api/listings` deve retornar somente registros com `status = "active"` que satisfaçam todos os filtros aplicados. Sem filtros, todos os registros ativos são retornados.

**Validates: Requirements 8.4**


---

## Testing Strategy

### Abordagem Dual: Unit/Example + Property-Based

Cada camada da arquitetura possui uma estratégia de teste adequada ao seu tipo de lógica:

#### Contratos Solidity (`contracts/test/`)

**Framework:** Hardhat + Chai + `hardhat-chai-matchers`
**PBT:** `fast-check` para geração de inputs aleatórios

| Arquivo | Tipo | Cobre |
|---------|------|-------|
| `AlbumTemplate.test.ts` | Unit + PBT | Properties 1, 2, 3, 4 |
| `AlbumFactory.test.ts` | Unit + PBT | Properties 5, 6 |
| `Marketplace.test.ts` | Unit + PBT | Properties 10, 11, 12, 13, 14, 15 |
| `Reentrancy.test.ts` | Unit (ataque) | Reentrância em `buyPack`, `buySticker`, `cancelListing` |

**Exemplo de property test (Hardhat + fast-check):**

```typescript
import fc from "fast-check";
import { expect } from "chai";
import { ethers } from "hardhat";

it("Property 2: rarityWeights != 100 always reverts", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.nat(100), { minLength: 1, maxLength: 10 })
        .filter(arr => arr.reduce((a, b) => a + b, 0) !== 100),
      async (weights) => {
        const Factory = await ethers.getContractFactory("KickMintAlbumTemplate");
        await expect(
          Factory.deploy("Test", ["ipfs://QmTest"], 10n ** 16n, 3, weights)
        ).to.be.revertedWith("RarityWeights must sum to 100");
      }
    ),
    { numRuns: 100 }
  );
});
```

#### Backend (`backend/src/__tests__/`)

**Framework:** Jest + Supertest
**PBT:** `fast-check`

| Arquivo | Tipo | Cobre |
|---------|------|-------|
| `albums.api.test.js` | Unit + PBT | Properties 8, 9 |
| `listings.api.test.js` | Unit + PBT | Property 16 |
| `eventListeners.test.js` | Integration (mock Tableland) | Requirements 5.1, 8.1–8.3 |

**Exemplo de property test (Jest + fast-check):**

```javascript
import fc from "fast-check";

test("Property 8: GET /api/albums always returns descending created_at", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(
        fc.record({ created_at: fc.date(), name: fc.string() }),
        { minLength: 2, maxLength: 20 }
      ),
      async (albums) => {
        // Seed mock DB, call handler, verify ordering
        const result = await getAlbums();
        for (let i = 1; i < result.length; i++) {
          expect(new Date(result[i-1].created_at) >= new Date(result[i].created_at)).toBe(true);
        }
      }
    ),
    { numRuns: 100 }
  );
});
```

#### Frontend (`frontend/__tests__/`)

**Framework:** Vitest + React Testing Library
**Mocks:** `wagmi` (mock hooks), Pinata API (MSW)

| Arquivo | Tipo | Cobre |
|---------|------|-------|
| `StickerUploader.test.tsx` | Unit + PBT | Property 7 |
| `CreatorPanel.test.tsx` | Unit (examples) | Requirements 4.1–4.7 |
| `P2PMarketplace.test.tsx` | Unit (examples) | Requirements 7.1–7.7 |

**Exemplo de property test (Vitest + fast-check):**

```typescript
import fc from "fast-check";
import { render, fireEvent } from "@testing-library/react";

test("Property 7: files > 5MB are rejected without API call", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 5 * 1024 * 1024 + 1, max: 50 * 1024 * 1024 }),
      fc.constantFrom("image/png", "image/jpeg", "image/gif"),
      async (size, mimeType) => {
        const file = new File([new ArrayBuffer(size)], "test.png", { type: mimeType });
        const onUpload = vi.fn();
        const { getByLabelText } = render(<StickerUploader onUpload={onUpload} />);
        fireEvent.change(getByLabelText(/imagem/i), { target: { files: [file] } });
        expect(onUpload).not.toHaveBeenCalled();
      }
    ),
    { numRuns: 50 }
  );
});
```

### Testes de Integração

| Cenário | Ferramenta | Descrição |
|---------|-----------|-----------|
| Deploy completo + compra de pack | Hardhat local fork | Deploy Factory + Template + buyPack end-to-end |
| Listagem + compra P2P | Hardhat local fork | listSticker → buySticker verifica balances |
| Backend + Tableland local | `@tableland/local` | Event listener → insert/update na tabela local |

### Configuração de Testes PBT

- Mínimo de **100 iterações** por property test (já demonstrado nos exemplos)
- Tag format: `// Feature: album-creator-marketplace, Property N: <property text>`
- Seed fixo opcional para reprodução de falhas: `{ numRuns: 100, seed: 42 }`

