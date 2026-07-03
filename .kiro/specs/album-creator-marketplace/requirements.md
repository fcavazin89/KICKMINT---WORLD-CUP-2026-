# Requirements Document

## Introduction

O **Album Creator Marketplace** é uma extensão da plataforma KickMint que permite a qualquer usuário criar e fazer o deploy de álbuns de figurinhas ERC-1155 personalizados via Factory Pattern, além de negociar figurinhas individualmente por meio de um marketplace P2P com escrow on-chain. O sistema reutiliza o contrato `KickMintAlbum` como template, refatorado para aceitar parâmetros no construtor, e adiciona dois novos contratos: `KickMintAlbumFactory` (deploy de álbuns) e `KickMintMarketplace` (escrow P2P). A interface integra um painel de criador em `/creator` e sub-abas P2P dentro da aba "Mercado" existente. Imagens são armazenadas no IPFS via Pinata; metadados de figurinhas e listagens de álbuns são indexados no Tableland na Sepolia testnet.

---

## Glossary

- **AlbumFactory**: Contrato `KickMintAlbumFactory` responsável por fazer deploy de instâncias parametrizadas de `KickMintAlbumTemplate`.
- **AlbumTemplate**: Contrato `KickMintAlbumTemplate`, refatoração do `KickMintAlbum` para aceitar parâmetros no constructor.
- **AlbumInstance**: Contrato ERC-1155 individual deployado pelo AlbumFactory para um álbum específico.
- **Creator**: Usuário com carteira conectada que realiza o deploy de um AlbumInstance via AlbumFactory.
- **Buyer**: Usuário com carteira conectada que compra pacotes de figurinhas de um AlbumInstance.
- **Seller**: Usuário com carteira conectada que lista uma figurinha no marketplace P2P.
- **Purchaser**: Usuário com carteira conectada que executa a compra de uma listagem P2P.
- **Marketplace**: Contrato `KickMintMarketplace` que gerencia escrow on-chain de listagens P2P.
- **Listing**: Oferta de venda de uma figurinha ERC-1155 registrada no Marketplace.
- **Pinata**: Serviço de pinning IPFS utilizado para armazenar imagens de figurinhas.
- **Tableland**: Banco de dados SQL on-chain na Sepolia utilizado para indexar álbuns, figurinhas e listagens.
- **CreatorPanel**: Rota `/creator` do frontend com interface de criação de álbuns.
- **MercadoTab**: Aba "Mercado" existente no BottomNav, que contém sub-abas "Pacotes" e "Figurinhas P2P".
- **PackPrice**: Preço em ETH para comprar um pacote de figurinhas de um AlbumInstance.
- **StickersPerPack**: Número de figurinhas distribuídas por pacote em um AlbumInstance.
- **RarityWeights**: Array de probabilidades percentuais (soma = 100) que define a chance de cada raridade ao abrir um pacote.
- **PlatformFee**: Taxa de 2,5% cobrada pelo Marketplace sobre o valor de cada transação P2P concluída.

---

## Requirements

### Requirement 1 — Refatoração do AlbumTemplate

**User Story:** Como Creator, quero que o contrato base de álbum aceite parâmetros de configuração no construtor, para que eu possa personalizar nome, figurinhas, preço e raridades sem alterar o código do contrato.

#### Acceptance Criteria

1. THE AlbumTemplate SHALL aceitar no construtor os seguintes parâmetros: `name` (string), `stickerURIs` (array de strings IPFS), `packPrice` (uint256 em wei), `stickersPerPack` (uint256) e `rarityWeights` (array de uint256 cuja soma seja exatamente 100).
2. IF a soma dos valores de `rarityWeights` for diferente de 100, THEN THE AlbumTemplate SHALL reverter o deploy com a mensagem "RarityWeights must sum to 100".
3. IF `stickerURIs` for um array vazio, THEN THE AlbumTemplate SHALL reverter o deploy com a mensagem "At least one sticker URI required".
4. IF `stickersPerPack` for zero, THEN THE AlbumTemplate SHALL reverter o deploy com a mensagem "StickersPerPack must be > 0".
5. IF `packPrice` for zero, THEN THE AlbumTemplate SHALL reverter o deploy com a mensagem "PackPrice must be > 0".
6. WHEN um Buyer invoca `buyPack()` enviando ETH maior ou igual a `packPrice`, THE AlbumTemplate SHALL mintar exatamente `stickersPerPack` tokens ERC-1155 para o endereço do Buyer, selecionados aleatoriamente com pesos definidos por `rarityWeights`.
7. WHEN `buyPack()` é executado com sucesso, THE AlbumTemplate SHALL emitir o evento `PackOpened(address indexed buyer, uint256[] stickerIds)`.
8. THE AlbumTemplate SHALL expor a função `uri(uint256 tokenId)` retornando a URI IPFS correspondente ao `stickerURIs[tokenId - 1]`.
9. THE AlbumTemplate SHALL herdar de `ERC1155`, `ERC1155Supply` e `Ownable` do OpenZeppelin.
10. THE AlbumTemplate SHALL expor as funções `setPackPrice(uint256)` e `withdraw()` restritas ao owner (Creator ou AlbumFactory conforme delegação).

---

### Requirement 2 — AlbumFactory: Deploy de Álbuns

**User Story:** Como Creator, quero fazer o deploy de um álbum customizado diretamente pela interface web, para que o contrato seja criado on-chain sem necessidade de conhecimento técnico.

#### Acceptance Criteria

1. THE AlbumFactory SHALL expor a função `createAlbum(string name, string[] stickerURIs, uint256 packPrice, uint256 stickersPerPack, uint256[] rarityWeights)` que realiza o deploy de um novo AlbumTemplate.
2. WHEN `createAlbum` é chamado com sucesso, THE AlbumFactory SHALL registrar o endereço do AlbumInstance deployado, o endereço do Creator (`msg.sender`) e o `name` em um mapeamento interno.
3. WHEN `createAlbum` é chamado com sucesso, THE AlbumFactory SHALL emitir o evento `AlbumCreated(address indexed creator, address indexed albumContract, string name)`.
4. THE AlbumFactory SHALL expor a função `getAlbumsByCreator(address creator)` que retorna um array de endereços de AlbumInstances criados por aquele Creator.
5. THE AlbumFactory SHALL expor a função `getAllAlbums()` que retorna todos os AlbumInstances deployados.
6. THE AlbumFactory SHALL expor a função `isKickMintAlbum(address contractAddress)` que retorna `true` se e somente se o endereço foi deployado pelo próprio AlbumFactory.

---

### Requirement 3 — Upload de Imagens via Pinata

**User Story:** Como Creator, quero fazer upload das imagens das figurinhas diretamente pelo painel de criação, para que os arquivos sejam armazenados no IPFS e as URIs geradas automaticamente.

#### Acceptance Criteria

1. WHEN o Creator seleciona um arquivo de imagem no CreatorPanel, THE CreatorPanel SHALL enviar o arquivo à API do Pinata via requisição HTTP POST autenticada com JWT de acesso restrito.
2. WHEN o upload ao Pinata for concluído com sucesso, THE CreatorPanel SHALL exibir a URI `ipfs://<CID>` gerada e armazená-la no estado local do formulário.
3. IF o upload ao Pinata falhar (resposta HTTP diferente de 2xx), THEN THE CreatorPanel SHALL exibir uma mensagem de erro indicando "Falha no upload da imagem. Tente novamente." e não prosseguir com o deploy.
4. THE CreatorPanel SHALL aceitar imagens nos formatos PNG, JPEG e GIF com tamanho máximo de 5 MB por arquivo.
5. IF o arquivo enviado exceder 5 MB ou estiver em formato não suportado, THEN THE CreatorPanel SHALL rejeitar o arquivo antes do upload e exibir mensagem de validação ao Creator.

---

### Requirement 4 — Painel do Criador (CreatorPanel)

**User Story:** Como Creator, quero uma rota dedicada `/creator` no frontend com formulário para configurar e deployar meu álbum, separada da navegação principal.

#### Acceptance Criteria

1. THE CreatorPanel SHALL ser acessível na rota `/creator` do Next.js, fora do BottomNav principal.
2. THE CreatorPanel SHALL exigir que o Creator conecte a carteira antes de exibir o formulário de criação; IF a carteira não estiver conectada, THEN THE CreatorPanel SHALL exibir o botão de conexão RainbowKit.
3. THE CreatorPanel SHALL conter um formulário com os seguintes campos: nome do álbum (texto), imagens das figurinhas (upload múltiplo), preço do pack em ETH (número), figurinhas por pack (número inteiro ≥ 1) e probabilidades de raridade por tier (números inteiros cuja soma seja 100).
4. WHEN o Creator submete o formulário com todos os campos válidos e carteira conectada, THE CreatorPanel SHALL invocar `createAlbum` no AlbumFactory via wagmi `useWriteContract`, exibindo estado de carregamento durante a transação.
5. WHEN a transação de `createAlbum` for confirmada on-chain, THE CreatorPanel SHALL exibir o endereço do AlbumInstance deployado com link para o Sepolia Etherscan.
6. IF a transação de `createAlbum` for rejeitada ou falhar, THEN THE CreatorPanel SHALL exibir mensagem de erro com o motivo retornado pelo contrato.
7. THE CreatorPanel SHALL listar os álbuns previamente criados pelo Creator conectado, exibindo nome, endereço do contrato e preço do pack.

---

### Requirement 5 — Indexação de Álbuns no Tableland

**User Story:** Como Buyer, quero visualizar todos os álbuns disponíveis na plataforma, para que eu possa descobrir e comprar pacotes de qualquer álbum criado.

#### Acceptance Criteria

1. WHEN o evento `AlbumCreated` é emitido pelo AlbumFactory, THE Backend SHALL inserir um registro na tabela Tableland `kickmint_albums_{chainId}` contendo: `contract_address`, `creator_address`, `name`, `pack_price`, `stickers_per_pack` e `created_at`.
2. THE Backend SHALL expor o endpoint `GET /api/albums` que retorna todos os registros da tabela `kickmint_albums_{chainId}` ordenados por `created_at DESC`.
3. THE Backend SHALL expor o endpoint `GET /api/albums/:creatorAddress` que retorna os álbuns criados pelo endereço especificado.
4. WHEN um AlbumInstance é retornado pela API, THE Backend SHALL incluir o campo `is_kickmint_album: true` verificado via `isKickMintAlbum()` no AlbumFactory.

---

### Requirement 6 — Marketplace P2P: Contrato de Escrow

**User Story:** Como Seller, quero listar minhas figurinhas para venda com preço definido, para que outros usuários possam comprá-las de forma trustless via escrow on-chain.

#### Acceptance Criteria

1. THE Marketplace SHALL expor a função `listSticker(address albumContract, uint256 tokenId, uint256 price)` que transfere o token do Seller para o contrato Marketplace como escrow.
2. WHEN `listSticker` é chamado, THE Marketplace SHALL verificar via `isKickMintAlbum(albumContract)` no AlbumFactory que `albumContract` é um contrato deployado pelo AlbumFactory; IF não for, THEN THE Marketplace SHALL reverter com "Not a KickMint album".
3. WHEN `listSticker` é chamado com parâmetros válidos, THE Marketplace SHALL criar uma Listing com `listingId` único, armazenando `seller`, `albumContract`, `tokenId`, `price` e status `Active`.
4. WHEN `listSticker` é executado com sucesso, THE Marketplace SHALL emitir o evento `Listed(uint256 indexed listingId, address indexed seller, address albumContract, uint256 tokenId, uint256 price)`.
5. THE Marketplace SHALL expor a função `buySticker(uint256 listingId)` payable.
6. WHEN `buySticker` é chamado com `msg.value` menor que `price` da Listing, THEN THE Marketplace SHALL reverter com "Insufficient ETH".
7. WHEN `buySticker` é chamado com valor correto em uma Listing `Active`, THE Marketplace SHALL transferir o token ERC-1155 do escrow para o Purchaser, enviar `price * 97.5 / 100` ao Seller, reter `price * 2.5 / 100` como PlatformFee no contrato e marcar a Listing como `Sold`.
8. WHEN `buySticker` é executado com sucesso, THE Marketplace SHALL emitir o evento `Sold(uint256 indexed listingId, address indexed purchaser, uint256 price)`.
9. THE Marketplace SHALL expor a função `cancelListing(uint256 listingId)` restrita ao Seller da respectiva Listing.
10. WHEN `cancelListing` é chamado pelo Seller da Listing, THE Marketplace SHALL transferir o token de volta ao Seller e marcar a Listing como `Cancelled`.
11. WHEN `cancelListing` é executado com sucesso, THE Marketplace SHALL emitir o evento `Cancelled(uint256 indexed listingId)`.
12. IF `cancelListing` for chamado por endereço diferente do Seller da Listing, THEN THE Marketplace SHALL reverter com "Not the seller".
13. THE Marketplace SHALL expor a função `withdrawFees()` restrita ao owner do contrato Marketplace para sacar as PlatformFees acumuladas.
14. THE Marketplace SHALL expor a função `getListingsByAlbum(address albumContract)` retornando todas as Listings `Active` para um dado álbum.
15. THE Marketplace SHALL expor a função `getListingsBySeller(address seller)` retornando todas as Listings `Active` de um dado Seller.

---

### Requirement 7 — Marketplace P2P: Interface (Sub-aba "Figurinhas P2P")

**User Story:** Como usuário, quero acessar o marketplace P2P dentro da aba "Mercado" existente, para que eu possa listar e comprar figurinhas sem sair do fluxo principal do app.

#### Acceptance Criteria

1. THE MercadoTab SHALL exibir duas sub-abas: "Pacotes" (conteúdo atual do Mercado) e "Figurinhas P2P" (marketplace P2P).
2. WHEN o usuário seleciona a sub-aba "Figurinhas P2P", THE MercadoTab SHALL exibir a lista de Listings `Active` carregada do Marketplace, com figurinha, álbum de origem, Seller e preço em ETH.
3. WHEN o Buyer clica em "Comprar" em uma Listing, THE MercadoTab SHALL invocar `buySticker(listingId)` no Marketplace com o valor correto via wagmi `useWriteContract`.
4. WHEN o Seller clica em "Listar Figurinha", THE MercadoTab SHALL exibir um modal para seleção de figurinha (a partir do balanceOf do usuário nos AlbumInstances KickMint), inserção de preço em ETH e confirmação de aprovação ERC-1155 seguida de `listSticker`.
5. WHILE uma transação de `listSticker` ou `buySticker` estiver pendente, THE MercadoTab SHALL exibir indicador de carregamento e desabilitar o botão correspondente.
6. WHEN uma transação de `cancelListing` é confirmada, THE MercadoTab SHALL remover a Listing da lista exibida sem necessidade de reload da página.
7. THE MercadoTab SHALL permitir que o Seller cancele uma Listing `Active` exibida com botão "Cancelar" visível apenas para o Seller conectado.

---

### Requirement 8 — Indexação do Marketplace no Tableland

**User Story:** Como Buyer, quero que as listagens P2P sejam indexadas de forma persistente, para que eu possa filtrá-las e consultá-las mesmo que não esteja conectado ao contrato em tempo real.

#### Acceptance Criteria

1. WHEN o evento `Listed` é emitido pelo Marketplace, THE Backend SHALL inserir um registro na tabela `kickmint_listings_{chainId}` com: `listing_id`, `seller_address`, `album_contract`, `token_id`, `price`, `status` = `"active"` e `created_at`.
2. WHEN o evento `Sold` é emitido pelo Marketplace, THE Backend SHALL atualizar o registro correspondente em `kickmint_listings_{chainId}` definindo `status` = `"sold"` e `sold_at`.
3. WHEN o evento `Cancelled` é emitido pelo Marketplace, THE Backend SHALL atualizar o registro correspondente em `kickmint_listings_{chainId}` definindo `status` = `"cancelled"`.
4. THE Backend SHALL expor o endpoint `GET /api/listings` que retorna todas as listagens com `status = "active"`, aceitando parâmetros de query `albumContract` e `seller` para filtragem.
5. THE Backend SHALL expor o endpoint `GET /api/listings/:listingId` que retorna os detalhes de uma Listing pelo seu `listing_id`.

---

### Requirement 9 — Deploy e Configuração (Hardhat + Sepolia)

**User Story:** Como desenvolvedor, quero scripts de deploy automatizados para AlbumFactory e Marketplace na Sepolia testnet, para que os contratos sejam implantados de forma reproduzível.

#### Acceptance Criteria

1. THE sistema SHALL conter scripts Hardhat em `contracts/scripts/` para deploy do AlbumFactory e do Marketplace na Sepolia testnet, lendo chave privada e RPC URL de variáveis de ambiente.
2. WHEN o script de deploy é executado com sucesso, THE sistema SHALL salvar os endereços deployados em `contracts/deployments/sepolia.json` com campos `albumFactory` e `marketplace`.
3. THE sistema SHALL conter arquivo `contracts/scripts/verify.ts` que submete os contratos ao Etherscan Sepolia para verificação via `hardhat-etherscan`, lendo a `ETHERSCAN_API_KEY` de variável de ambiente.
4. THE `frontend/config/web3.ts` SHALL ser atualizado para exportar os endereços de `AlbumFactory` e `Marketplace` lidos de `deployments/sepolia.json`.

---

### Requirement 10 — Segurança e Validações On-chain

**User Story:** Como usuário, quero que os contratos implementem proteções básicas contra abusos, para que meus fundos e figurinhas estejam seguros.

#### Acceptance Criteria

1. THE AlbumTemplate SHALL utilizar `ReentrancyGuard` do OpenZeppelin em `buyPack()`.
2. THE Marketplace SHALL utilizar `ReentrancyGuard` do OpenZeppelin em `buySticker()` e `cancelListing()`.
3. IF `buySticker` for chamado em uma Listing com status diferente de `Active`, THEN THE Marketplace SHALL reverter com "Listing not active".
4. THE Marketplace SHALL verificar, no momento de `buySticker`, que o token ainda está em posse do contrato (escrow) antes de realizar a transferência.
5. THE AlbumFactory SHALL armazenar o mapeamento de álbuns deployados de forma que `isKickMintAlbum` não possa ser manipulado externamente (mapping `private` acessado apenas por getter).
