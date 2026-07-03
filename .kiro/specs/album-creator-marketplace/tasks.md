# Implementation Plan: Album Creator Marketplace

## Overview

Extensão do KickMint com três capacidades: (1) deploy de álbuns ERC-1155 via Factory Pattern; (2) marketplace P2P com escrow on-chain para figurinhas individuais; (3) painel `/creator` no frontend. A ordem de implementação segue a cadeia de dependências: contratos Solidity → backend/indexação → frontend → integração e testes.

---

## Tasks

- [x] 1. Configurar ambiente de contratos e dependências
  - [x] 1.1 Instalar dependências Hardhat: `@openzeppelin/contracts`, `@chainlink/contracts`, `fast-check`, `hardhat-chai-matchers`, `@nomicfoundation/hardhat-ethers`
    - Verificar `package.json` existente em `contracts/` e adicionar apenas as ausentes
    - _Requirements: 1.9, 9.1_
  - [x] 1.2 Criar estrutura de diretórios: `contracts/contracts/`, `contracts/test/`, `contracts/scripts/`, `contracts/deployments/`
    - _Requirements: 9.1_

- [ ] 2. Implementar contrato `KickMintAlbumTemplate`
  - [x] 2.1 Criar `contracts/contracts/KickMintAlbumTemplate.sol` com herança de `ERC1155`, `ERC1155Supply`, `Ownable`, `ReentrancyGuard`
    - Declarar variáveis de estado: `albumName`, `packPrice`, `stickersPerPack`, `rarityWeights`, `_stickerURIs`, `_nonce`
    - _Requirements: 1.1, 1.9_a
    - `revert("StickersPerPack must be > 0")` se `stickersPerPack == 0`
    - `revert("PackPrice must be > 0")` se `packPrice == 0`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  - [x] 2.3 Implementar `buyPack()` com lógica de randomness e seleção por `rarityWeights`
    - `keccak256(block.timestamp, block.prevrandao, msg.sender, _nonce++, i)` por token mintado
    - Acumular pesos para mapear hash → tier → tokenId dentro do range do tier
    - Emitir `PackOpened(buyer, stickerIds[])`
    - `require(msg.value >= packPrice, "ETH insuficiente")`
    - _Requirements: 1.6, 1.7_
  - [x] 2.4 Implementar `uri(uint256 tokenId)` e funções `setPackPrice`, `withdraw` restritas ao owner
    - `uri` retorna `_stickerURIs[tokenId - 1]`
    - _Requirements: 1.8, 1.10_
  - [x] 2.5 Escrever testes unitários para o constructor (exemplos de revert)
    - Testar cada condição de revert individualmente
    - _Requirements: 1.2, 1.3, 1.4, 1.5_
  - [x] 2.6 Escrever property test — Property 1: Constructor Parameter Round-Trip
    - **Property 1: Constructor Parameter Round-Trip**
    - **Validates: Requirements 1.1, 1.8**
  - [x] 2.7 Escrever property test — Property 2: RarityWeights Inválidos Sempre Revertem
    - **Property 2: RarityWeights Inválidos Sempre Revertem**
    - **Validates: Requirements 1.2**
  - [x] 2.8 Escrever property test — Property 3: BuyPack Minta Exatamente stickersPerPack Tokens
    - **Property 3: BuyPack Minta Exatamente stickersPerPack Tokens**
    - **Validates: Requirements 1.6, 1.7**
  - [x] 2.9 Escrever property test — Property 4: Controles de Owner São Exclusivos
    - **Property 4: Controles de Owner São Exclusivos**
    - **Validates: Requirements 1.10**

- [ ] 3. Implementar contrato `KickMintAlbumFactory`
  - [x] 3.1 Criar `contracts/contracts/KickMintAlbumFactory.sol` com mappings privados e array `_allAlbums`
    - `mapping(address => bool) private _isKickMintAlbum`
    - `mapping(address => address[]) private _albumsByCreator`
    - `address[] private _allAlbums`
    - _Requirements: 2.1, 10.5_
  - [x] 3.2 Implementar `createAlbum(...)` que faz `new KickMintAlbumTemplate(...)`, transfere ownership para `msg.sender`, registra endereços e emite `AlbumCreated`
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 3.3 Implementar view functions: `getAlbumsByCreator`, `getAllAlbums`, `isKickMintAlbum`
    - _Requirements: 2.4, 2.5, 2.6_
  - [x] 3.4 Escrever testes unitários para `createAlbum` (exemplos: creator correto, evento emitido)
    - _Requirements: 2.2, 2.3_
  - [x] 3.5 Escrever property test — Property 5: Factory Registration Round-Trip
    - **Property 5: Factory Registration Round-Trip**
    - **Validates: Requirements 2.2, 2.4, 2.5, 2.6**
  - [x] 3.6 Escrever property test — Property 6: isKickMintAlbum Rejeita Endereços Arbitrários
    - **Property 6: isKickMintAlbum Rejeita Endereços Arbitrários**
    - **Validates: Requirements 2.6, 10.5**

- [ ] 4. Implementar contrato `KickMintMarketplace`
  - [x] 4.1 Criar `contracts/contracts/KickMintMarketplace.sol` com struct `Listing`, enum `ListingStatus` e mappings privados
    - Declarar `IKickMintAlbumFactory`, `PLATFORM_FEE_BPS = 250`, `_nextListingId`, `_accumulatedFees`
    - _Requirements: 6.1, 6.3_
  - [x] 4.2 Implementar `listSticker(albumContract, tokenId, price)`: validar `isKickMintAlbum`, transferir token para escrow, criar Listing, emitir `Listed`
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  - [x] 4.3 Implementar `buySticker(listingId)`: verificar `status == Active`, calcular fee split, transferir token ao Purchaser, pagar Seller, acumular fee, emitir `Sold`
    - Verificar `msg.value >= listing.price`; verificar escrow (`balanceOf(address(this), tokenId) >= 1`)
    - `sellerAmount = price * (10000 - 250) / 10000`
    - _Requirements: 6.5, 6.6, 6.7, 6.8, 10.2, 10.3, 10.4_
  - [x] 4.4 Implementar `cancelListing(listingId)`: verificar `msg.sender == seller`, devolver token, marcar `Cancelled`, emitir `Cancelled`
    - _Requirements: 6.9, 6.10, 6.11, 6.12_
  - [x] 4.5 Implementar `withdrawFees()` restrita ao owner e view functions `getListingsByAlbum`, `getListingsBySeller`, `getListing`
    - `getListingsByAlbum` e `getListingsBySeller` retornam apenas status `Active`
    - _Requirements: 6.13, 6.14, 6.15_
  - [x] 4.6 Escrever testes de reentrância (`Reentrancy.test.ts`)
    - Atacar `buySticker` e `cancelListing` com contrato malicioso
    - _Requirements: 10.2_
  - [x] 4.7 Escrever property test — Property 10: listSticker Rejeita Contratos Não-KickMint
    - **Property 10: listSticker Rejeita Contratos Não-KickMint**
    - **Validates: Requirements 6.2**
  - [x] 4.8 Escrever property test — Property 11: Listing Creation Round-Trip
    - **Property 11: Listing Creation Round-Trip**
    - **Validates: Requirements 6.3**
  - [x] 4.9 Escrever property test — Property 12: Fee Split Invariante
    - **Property 12: Fee Split Invariante**
    - **Validates: Requirements 6.7**
  - [x] 4.10 Escrever property test — Property 13: cancelListing Acesso Exclusivo do Seller
    - **Property 13: cancelListing Acesso Exclusivo do Seller**
    - **Validates: Requirements 6.9, 6.12**
  - [x] 4.11 Escrever property test — Property 14: Filtros de Listagens Retornam Apenas Active
    - **Property 14: Filtros de Listagens Retornam Apenas Active**
    - **Validates: Requirements 6.14, 6.15**
  - [x] 4.12 Escrever property test — Property 15: buySticker em Listing Não-Active Sempre Reverte
    - **Property 15: buySticker em Listing Não-Active Sempre Reverte**
    - **Validates: Requirements 10.3**

- [ ] 5. Checkpoint — Contratos
  - Garantir que todos os testes Hardhat passem (`npx hardhat test`). Resolver pendências antes de avançar para backend e frontend.

- [x] 6. Scripts de deploy e verificação (Hardhat)
  - [x] 6.1 Criar `contracts/scripts/deploy.ts`: deploy `KickMintAlbumFactory`, depois `KickMintMarketplace(factory.address)`, salvar endereços em `contracts/deployments/sepolia.json`
    - _Requirements: 9.1, 9.2_
  - [x] 6.2 Criar `contracts/scripts/verify.ts`: verificar ambos os contratos no Etherscan Sepolia via `hardhat-etherscan`
    - _Requirements: 9.3_
  - [x] 6.3 Criar `contracts/deployments/sepolia.json` com campos `albumFactory` e `marketplace` (valores placeholder até o deploy real)
    - _Requirements: 9.2, 9.4_

- [x] 7. Atualizar tabelas Tableland no backend
  - [x] 7.1 Adicionar constantes `TABLES.albums` e `TABLES.listings` em `backend/src/index.js` lidas de variáveis de ambiente `TABLELAND_ALBUMS_TABLE` e `TABLELAND_LISTINGS_TABLE`
    - _Requirements: 5.1, 8.1_
  - [x] 7.2 Criar `backend/scripts/create-tables.mjs` (ou atualizar o existente) com os DDL das tabelas `kickmint_albums_{chainId}` e `kickmint_listings_{chainId}` via Tableland SDK
    - Incluir campos definidos no design: `id`, `contract_address`, `creator_address`, `name`, `pack_price`, `stickers_per_pack`, `created_at`
    - Incluir campos: `id`, `listing_id`, `seller_address`, `album_contract`, `token_id`, `price`, `status`, `created_at`, `sold_at`
    - _Requirements: 5.1, 8.1_
  - [x] 7.3 Adicionar variáveis de ambiente a `backend/.env.example`: `TABLELAND_ALBUMS_TABLE`, `TABLELAND_LISTINGS_TABLE`, `ALBUM_FACTORY_ADDRESS`, `MARKETPLACE_ADDRESS`
    - _Requirements: 9.1_

- [x] 8. Implementar event listeners no backend
  - [x] 8.1 Instanciar `albumFactoryContract` e `marketplaceContract` com ethers.js em `backend/src/index.js` usando ABIs e endereços das variáveis de ambiente
    - _Requirements: 5.1, 8.1_
  - [x] 8.2 Implementar listener `AlbumCreated`: ler `packPrice` e `stickersPerPack` do AlbumInstance deployado; inserir com `INSERT OR IGNORE` na tabela `kickmint_albums`
    - _Requirements: 5.1_
  - [x] 8.3 Implementar listener `Listed`: inserir registro em `kickmint_listings` com `status = 'active'`
    - _Requirements: 8.1_
  - [x] 8.4 Implementar listener `Sold`: `UPDATE kickmint_listings SET status='sold', sold_at=... WHERE listing_id=...`
    - _Requirements: 8.2_
  - [x] 8.5 Implementar listener `Cancelled`: `UPDATE kickmint_listings SET status='cancelled' WHERE listing_id=...`
    - _Requirements: 8.3_

- [x] 9. Implementar endpoints REST no backend
  - [x] 9.1 Implementar `GET /api/albums`: query Tableland `ORDER BY created_at DESC`, retornar array com `is_kickmint_album: true` em cada registro
    - _Requirements: 5.2, 5.4_
  - [x] 9.2 Implementar `GET /api/albums/:creatorAddress`: filtrar por `creator_address = :creatorAddress`
    - _Requirements: 5.3_
  - [x] 9.3 Implementar `GET /api/listings`: retornar registros com `status = 'active'`; suportar query params `albumContract` e `seller`
    - _Requirements: 8.4_
  - [x] 9.4 Implementar `GET /api/listings/:listingId`: retornar detalhes de uma Listing pelo `listing_id`
    - _Requirements: 8.5_
  - [ ]* 9.5 Escrever testes Jest para `GET /api/albums` com Supertest
    - _Requirements: 5.2_
  - [ ]* 9.6 Escrever property test — Property 8: API Albums Ordenação Decrescente
    - **Property 8: API Albums Ordenação Decrescente**
    - **Validates: Requirements 5.2**
  - [ ]* 9.7 Escrever property test — Property 9: API Albums por Creator Filtra Corretamente
    - **Property 9: API Albums por Creator Filtra Corretamente**
    - **Validates: Requirements 5.3**
  - [ ]* 9.8 Escrever property test — Property 16: API Listings Filtragem Correta
    - **Property 16: API Listings Filtragem Correta**
    - **Validates: Requirements 8.4**
  - [ ]* 9.9 Escrever testes de integração para event listeners com mock Tableland (`eventListeners.test.js`)
    - Simular eventos `AlbumCreated`, `Listed`, `Sold`, `Cancelled` e verificar writes na tabela local
    - _Requirements: 5.1, 8.1, 8.2, 8.3_

- [ ] 10. Checkpoint — Backend
  - Garantir que todos os testes Jest passem (`npm test` em `backend/`). Verificar endpoints com curl/Postman contra Tableland na Sepolia antes de avançar para frontend.

- [x] 11. Atualizar `frontend/config/web3.ts` com ABIs e endereços dos novos contratos
  - [x] 11.1 Exportar `ALBUM_FACTORY_ADDRESS` e `MARKETPLACE_ADDRESS` lidos de `contracts/deployments/sepolia.json`
    - _Requirements: 9.4_
  - [x] 11.2 Exportar `ALBUM_FACTORY_ABI` com as assinaturas: `createAlbum`, `getAlbumsByCreator`, `getAllAlbums`, `isKickMintAlbum`, evento `AlbumCreated`
    - _Requirements: 9.4_
  - [x] 11.3 Exportar `MARKETPLACE_ABI` com as assinaturas: `listSticker`, `buySticker`, `cancelListing`, `withdrawFees`, `getListingsByAlbum`, `getListingsBySeller`, `getListing`, eventos `Listed`, `Sold`, `Cancelled`
    - _Requirements: 9.4_

- [x] 12. Implementar componente `StickerUploader`
  - [x] 12.1 Criar `frontend/components/StickerUploader.tsx` com input de upload múltiplo
    - Validação client-side: formato `image/png | image/jpeg | image/gif`; tamanho ≤ 5 MB
    - Rejeitar arquivo antes de qualquer chamada à API Pinata se inválido; exibir mensagem de erro
    - _Requirements: 3.4, 3.5_
  - [x] 12.2 Implementar upload para Pinata: `POST https://api.pinata.cloud/pinning/pinFileToIPFS` com `Authorization: Bearer <PINATA_JWT>`
    - Exibir preview da imagem após upload bem-sucedido; armazenar URI `ipfs://<CID>` no estado
    - Se Pinata retornar não-2xx: exibir toast "Falha no upload da imagem. Tente novamente." e não avançar
    - _Requirements: 3.1, 3.2, 3.3_
  - [ ]* 12.3 Escrever property test — Property 7: Arquivos Inválidos São Rejeitados Antes do Upload
    - **Property 7: Validação de Upload — Arquivos Inválidos São Rejeitados Antes do Upload**
    - **Validates: Requirements 3.4, 3.5**

- [x] 13. Implementar componente `RarityTierEditor`
  - [x] 13.1 Criar `frontend/components/RarityTierEditor.tsx` com N campos numéricos para pesos por tier
    - Exibir soma em tempo real; desabilitar submit se soma ≠ 100
    - _Requirements: 4.3_

- [x] 14. Implementar rota `/creator` — `CreatorPanel`
  - [x] 14.1 Criar `frontend/app/creator/page.tsx` com `WalletGate`: exibir `ConnectButton` RainbowKit se carteira desconectada
    - _Requirements: 4.1, 4.2_
  - [x] 14.2 Criar `frontend/components/AlbumForm.tsx` compondo `StickerUploader`, `RarityTierEditor` e campos de texto/número
    - Campos: `albumName` (não vazio), `packPrice` (> 0 ETH), `stickersPerPack` (inteiro ≥ 1)
    - `DeployButton` desabilitado enquanto formulário inválido
    - _Requirements: 4.3_
  - [x] 14.3 Implementar `DeployButton` que invoca `createAlbum` via `useWriteContract` (wagmi) e exibe spinner durante a tx
    - _Requirements: 4.4_
  - [x] 14.4 Implementar `DeployStatus`: exibir endereço do AlbumInstance com link Etherscan Sepolia após confirmação; exibir mensagem de erro em caso de revert
    - _Requirements: 4.5, 4.6_
  - [x] 14.5 Implementar `CreatorAlbumList`: buscar `GET /api/albums/:creatorAddress` e listar álbuns com nome, endereço e preço do pack
    - _Requirements: 4.7_
  - [ ]* 14.6 Escrever testes Vitest/RTL para `CreatorPanel` (exemplos: wallet desconectada, formulário inválido, deploy bem-sucedido)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

- [x] 15. Implementar componente `MercadoTab` com sub-abas
  - [x] 15.1 Criar `frontend/components/MercadoTab.tsx` com estado local de sub-aba (`"pacotes" | "p2p"`) e `SubTabBar`
    - Mover conteúdo atual de `page.tsx` (aba mercado) para sub-aba "Pacotes" (`PackStore`)
    - _Requirements: 7.1_
  - [x] 15.2 Atualizar `frontend/app/page.tsx` para usar `<MercadoTab />` na aba "mercado"
    - _Requirements: 7.1_

- [x] 16. Implementar `P2PMarketplace` e componentes filhos
  - [x] 16.1 Criar `frontend/components/P2PMarketplace.tsx` que faz `GET /api/listings?status=active` ao montar e refetch após cada tx confirmada
    - Renderizar grid de `ListingCard` para cada listing ativo
    - _Requirements: 7.2_
  - [x] 16.2 Criar `frontend/components/ListingCard.tsx`: exibir imagem da figurinha (via `uri(tokenId)` do álbum), nome do álbum, seller truncado, preço em ETH
    - Botão "Comprar": invocar `buySticker(listingId)` com `value = listing.price` via `useWriteContract`
    - Botão "Cancelar": visível apenas quando `connectedAddress == listing.seller`; invocar `cancelListing(listingId)`
    - Exibir loading spinner enquanto tx pendente; desabilitar botão
    - _Requirements: 7.2, 7.3, 7.5, 7.6, 7.7_
  - [x] 16.3 Criar `frontend/components/ListStickerModal.tsx`
    - Carregar todos os AlbumInstances via `GET /api/albums`; para cada álbum chamar `balanceOf(address, tokenId)` e exibir somente figurinhas com `balance > 0`
    - Campo de preço em ETH; fluxo: `setApprovalForAll(marketplace, true)` (se não aprovado) → `listSticker(albumContract, tokenId, priceWei)`
    - Indicadores de loading durante aprovação e listagem
    - _Requirements: 7.4, 7.5_
  - [ ]* 16.4 Escrever testes Vitest/RTL para `P2PMarketplace` (exemplos: listagens carregadas, botão Cancelar visível só para seller)
    - _Requirements: 7.2, 7.3, 7.6, 7.7_
  - [ ]* 16.5 Escrever testes Vitest/RTL para `ListStickerModal` (exemplos: fluxo de aprovação + listagem, figurinhas com balance 0 não exibidas)
    - _Requirements: 7.4, 7.5_

- [ ] 17. Checkpoint — Frontend
  - Garantir que todos os testes Vitest passem (`vitest --run` em `frontend/`). Verificar navegação entre sub-abas e fluxo completo de criação de álbum no ambiente local antes de avançar para integração.

- [x] 18. Integração end-to-end e testes de integração Hardhat
  - [x] 18.1 Escrever teste de integração Hardhat: deploy completo (Factory + Template via `createAlbum`) + `buyPack` verificando balances ERC-1155
    - _Requirements: 1.6, 2.1, 2.2_
  - [x] 18.2 Escrever teste de integração Hardhat: `listSticker → buySticker` verificando transferência de token, pagamento ao seller e fee acumulada
    - _Requirements: 6.1, 6.5, 6.7_
  - [ ] 18.3 Escrever teste de integração backend: event listener `AlbumCreated` → insert Tableland com `@tableland/local`
    - _Requirements: 5.1_
  - [ ] 18.4 Escrever teste de integração backend: event listeners `Listed → Sold` e `Listed → Cancelled` → updates Tableland
    - _Requirements: 8.1, 8.2, 8.3_

- [ ] 19. Checkpoint Final — Todos os testes
  - Garantir que todos os testes passem (Hardhat + Jest + Vitest). Confirmar que `contracts/deployments/sepolia.json` está atualizado com os endereços da Sepolia. Pedir ao usuário confirmação antes de quaisquer deploys em rede pública.

---

## Notes

- Tasks marcadas com `*` são opcionais e podem ser puladas para um MVP mais rápido
- Cada task referencia requisitos específicos para rastreabilidade
- Checkpoints garantem validação incremental antes de avançar camadas
- A ordem seguida é: contratos → scripts/deploy → backend (tabelas + listeners + endpoints) → frontend (config + componentes) → integração
- Testes PBT usam `fast-check` com mínimo de 100 iterações por propriedade
- Listener de eventos usa `INSERT OR IGNORE` / `ON CONFLICT` para idempotência

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "4.2"] },
    { "id": 3, "tasks": ["2.3", "2.4", "3.3", "4.3", "4.4"] },
    { "id": 4, "tasks": ["2.5", "2.6", "2.7", "2.8", "2.9", "3.4", "3.5", "3.6", "4.5"] },
    { "id": 5, "tasks": ["4.6", "4.7", "4.8", "4.9", "4.10", "4.11", "4.12"] },
    { "id": 6, "tasks": ["6.1", "6.2", "6.3", "7.1", "7.2", "7.3"] },
    { "id": 7, "tasks": ["8.1", "11.1", "11.2", "11.3"] },
    { "id": 8, "tasks": ["8.2", "8.3", "8.4", "8.5", "12.1", "13.1"] },
    { "id": 9, "tasks": ["9.1", "9.2", "9.3", "9.4", "12.2", "14.1"] },
    { "id": 10, "tasks": ["9.5", "9.6", "9.7", "9.8", "9.9", "12.3", "14.2"] },
    { "id": 11, "tasks": ["14.3", "15.1", "15.2"] },
    { "id": 12, "tasks": ["14.4", "14.5", "16.1"] },
    { "id": 13, "tasks": ["14.6", "16.2", "16.3"] },
    { "id": 14, "tasks": ["16.4", "16.5"] },
    { "id": 15, "tasks": ["18.1", "18.2", "18.3", "18.4"] }
  ]
}
```
