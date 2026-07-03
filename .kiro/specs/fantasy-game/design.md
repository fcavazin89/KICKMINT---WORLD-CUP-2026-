# Design Document — KickMint Fantasy Game

## Overview

O KickMint Fantasy Game estende a plataforma existente com uma camada de competição onde os usuários constroem times usando suas figurinhas NFT (ERC-1155, tokenIds 1–16) e competem em ligas com pontuação baseada em estatísticas reais da API-Football.

A arquitetura adiciona dois novos smart contracts Solidity, quatro novas tabelas no Tableland, um conjunto de rotas REST no backend Node.js existente e uma nova aba "Fantasy" na aplicação Next.js 14.

**Princípios de design:**
- Validações críticas de posse e integridade ficam on-chain; lógica de pontuação e ranking fica no backend off-chain com persistência no Tableland.
- Os novos contratos são independentes do `KickMintAlbum` mas o referenciam como fonte de verdade para posse de figurinhas.
- O frontend segue o estilo e padrões já estabelecidos (glassmorphism, Framer Motion, wagmi v2).

---

## Architecture

```mermaid
graph TD
    subgraph "Sepolia Testnet"
        KMA[KickMintAlbum ERC-1155\n0x57C26AFC8422...]
        FTN[FantasyTeamNFT ERC-721\nSoulbound]
        FL[FantasyLeague ERC-721\n+ ETH Custody]
        TBL[Tableland\nfantasy_teams\nfantasy_leagues\nfantasy_rounds\nfantasy_round_scores]
        KMA -.->|balanceOf queries| FTN
        KMA -.->|balanceOf queries| FL
        FL -.->|reads team data| FTN
    end

    subgraph "Backend — Node.js + Express"
        API[Fantasy Router\n/api/fantasy/*]
        SCHED[Cron Scheduler\n30 min intervals]
        SCORE[Score Engine\nprocessMatchEvents]
        EIP[EIP-712 Verifier]
        API --> SCORE
        SCHED --> SCORE
        SCORE --> TBL
        API --> EIP
        API --> TBL
    end

    subgraph "External"
        APIF[API-Football\nv3.football.api-sports.io]
    end

    subgraph "Frontend — Next.js 14"
        FP[Fantasy Page\n/fantasy tab]
        TB[TeamBuilder]
        LV[LeagueView]
        RV[RankingView]
        FP --> TB
        FP --> LV
        FP --> RV
    end

    SCHED --> APIF
    TB -->|wagmi useContractWrite| FTN
    LV -->|wagmi useContractWrite| FL
    FP -->|HTTP| API
    RV -->|HTTP| API
```

**Fluxo principal de dados:**

1. Usuário seleciona 11 figurinhas + formação + capitão no frontend.
2. Frontend chama `FantasyTeamNFT.mintTeam()` via wagmi — o contrato valida posse no KickMintAlbum.
3. Backend registra o time off-chain via `POST /api/fantasy/team` (assinatura EIP-712).
4. Cron a cada 30 min busca eventos na API-Football, calcula pontos e atualiza Tableland.
5. Ao encerrar rodada, backend calcula rankings finais e aciona distribuição de prêmios nos contratos.

---

## Components and Interfaces

### Smart Contracts

#### FantasyTeamNFT

```
interface IFantasyTeamNFT {
    // Mint team NFT for the caller (one per address)
    function mintTeam(
        uint256[11] calldata stickerIds,
        uint8 formation,           // 0=4-3-3, 1=4-4-2, 2=3-5-2
        uint256 captainTokenId
    ) external;

    // Update existing team (reverts if caller has no team or round is active)
    function updateTeam(
        uint256[11] calldata stickerIds,
        uint8 formation,
        uint256 captainTokenId
    ) external;

    // Read team metadata
    function getTeam(address owner) external view returns (
        uint256[11] memory stickerIds,
        uint8 formation,
        uint256 captainTokenId,
        uint256 tokenId
    );

    // Check if address has an active team
    function hasTeam(address owner) external view returns (bool);

    // ERC-721: transfer ALWAYS reverts (soulbound)
    // transferFrom, safeTransferFrom, approve, setApprovalForAll all revert
}
```

#### FantasyLeague

```
interface IFantasyLeague {
    // Create a new private league
    function createLeague(
        uint256 entryFeeWei,
        uint16 maxParticipants,
        bool isPublic
    ) external returns (uint256 leagueId, bytes8 accessCode);

    // Join a public league (no fee)
    function joinPublicLeague(uint256 leagueId) external;

    // Join a private league with access code
    function joinPrivateLeague(
        uint256 leagueId,
        bytes8 accessCode
    ) external payable;

    // Operator: finalize league and distribute prizes
    function finalizeleague(
        uint256 leagueId,
        address[] calldata rankedWinners   // ordered by score descending
    ) external;

    // Claim prize if push transfer failed
    function claimPrize() external;

    // Operator: collect platform fees (5% of each prize pool)
    function withdrawFees() external;

    // Read league details
    function getLeague(uint256 leagueId) external view returns (
        address creator,
        uint256 entryFeeWei,
        uint256 prizePool,
        uint16 maxParticipants,
        uint16 participantCount,
        bool isPublic,
        bool isFinalized,
        bytes8 accessCode
    );

    // Events
    event LeagueCreated(uint256 indexed leagueId, address indexed creator, bool isPublic);
    event ParticipantJoined(uint256 indexed leagueId, address indexed participant);
    event PrizeDistributed(uint256 indexed leagueId, address[] winners, uint256[] amounts);
    event PrizeClaimAvailable(address indexed recipient, uint256 amount);
}
```

### Backend Routes (Fantasy Router)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/fantasy/team` | EIP-712 | Registrar/atualizar time no Tableland |
| GET | `/api/fantasy/team/:walletAddress` | — | Obter time atual do usuário |
| POST | `/api/fantasy/league` | EIP-712 | Criar liga (retorna código e endereço) |
| POST | `/api/fantasy/league/:leagueId/join` | EIP-712 | Inscrever time em uma liga |
| GET | `/api/fantasy/league/:leagueId` | — | Detalhes da liga |
| GET | `/api/fantasy/ranking/:leagueId` | — | Ranking completo da liga |
| GET | `/api/fantasy/ranking/:leagueId/round/:roundId` | — | Ranking de rodada específica |
| POST | `/api/fantasy/round/start` | Operator | Iniciar nova rodada |
| POST | `/api/fantasy/round/end` | Operator | Encerrar rodada e calcular pontuações |

### Frontend Components

| Component | Location | Responsibility |
|-----------|----------|----------------|
| `FantasyPage` | `app/fantasy/page.tsx` | Container com sub-navegação Meu Time / Ligas / Ranking |
| `TeamBuilder` | `components/fantasy/TeamBuilder.tsx` | Seleção de jogadores, formação e capitão |
| `FootballField` | `components/fantasy/FootballField.tsx` | Renderização visual do campo com posições |
| `LeagueView` | `components/fantasy/LeagueView.tsx` | Listagem e ingresso em ligas |
| `LeagueCard` | `components/fantasy/LeagueCard.tsx` | Card de uma liga com status e prize pool |
| `RankingView` | `components/fantasy/RankingView.tsx` | Tabela de ranking com abas Rodada/Temporada |
| `RankingRow` | `components/fantasy/RankingRow.tsx` | Linha do ranking com destaque para o usuário |

---

## Data Models

### Tableland — Novas Tabelas

#### `fantasy_teams`
```sql
CREATE TABLE fantasy_teams (
    id              INTEGER PRIMARY KEY,
    wallet_address  TEXT NOT NULL UNIQUE,
    token_id        INTEGER NOT NULL,           -- ERC-721 tokenId no FantasyTeamNFT
    sticker_ids     TEXT NOT NULL,              -- JSON array [id1, ..., id11]
    formation       TEXT NOT NULL,              -- "4-3-3" | "4-4-2" | "3-5-2"
    captain_id      INTEGER NOT NULL,           -- tokenId do capitão
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
);
```

#### `fantasy_leagues`
```sql
CREATE TABLE fantasy_leagues (
    id                  INTEGER PRIMARY KEY,
    contract_league_id  INTEGER NOT NULL,       -- leagueId on-chain
    creator_wallet      TEXT NOT NULL,
    entry_fee_wei       TEXT NOT NULL,          -- string para bigint seguro
    prize_pool_wei      TEXT NOT NULL DEFAULT '0',
    max_participants    INTEGER NOT NULL,
    participant_count   INTEGER NOT NULL DEFAULT 0,
    is_public           INTEGER NOT NULL,       -- 0 | 1
    is_finalized        INTEGER NOT NULL DEFAULT 0,
    access_code         TEXT,                   -- null se pública
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);
```

#### `fantasy_rounds`
```sql
CREATE TABLE fantasy_rounds (
    id          INTEGER PRIMARY KEY,
    league_id   INTEGER NOT NULL,
    round_number INTEGER NOT NULL,
    status      TEXT NOT NULL,                 -- "active" | "closed"
    started_at  TEXT NOT NULL,
    ended_at    TEXT
);
```

#### `fantasy_round_scores`
```sql
CREATE TABLE fantasy_round_scores (
    id              INTEGER PRIMARY KEY,
    round_id        INTEGER NOT NULL,
    league_id       INTEGER NOT NULL,
    wallet_address  TEXT NOT NULL,
    round_points    INTEGER NOT NULL DEFAULT 0,
    season_points   INTEGER NOT NULL DEFAULT 0,
    rank_position   INTEGER,
    updated_at      TEXT NOT NULL,
    UNIQUE(round_id, wallet_address)
);
```

### Smart Contract Storage (Solidity)

#### FantasyTeamNFT Storage
```solidity
struct TeamData {
    uint256[11] stickerIds;
    uint8       formation;      // 0=4-3-3, 1=4-4-2, 2=3-5-2
    uint256     captainTokenId;
}

mapping(address => uint256) public ownerToTokenId;   // address → tokenId (0 = no team)
mapping(uint256 => TeamData) private _teams;          // tokenId → TeamData
uint256 private _nextTokenId;
```

#### FantasyLeague Storage
```solidity
struct League {
    address  creator;
    uint256  entryFeeWei;
    uint256  prizePool;
    uint256  platformFees;      // 5% accumulated
    uint16   maxParticipants;
    uint16   participantCount;
    bool     isPublic;
    bool     isFinalized;
    bytes8   accessCode;
}

struct Participant {
    address wallet;
    uint256 teamTokenId;
}

mapping(uint256 => League) public leagues;
mapping(uint256 => Participant[]) public leagueParticipants;
mapping(uint256 => mapping(address => bool)) public hasJoined;
mapping(address => uint256) public pendingClaims;    // fallback for failed transfers
uint256 public accumulatedPlatformFees;
uint256 private _nextLeagueId;
```

### Backend In-Memory State

```typescript
interface ActiveRound {
    roundId:   number;
    leagueId:  number;
    startedAt: string;
    // map walletAddress → round score accumulator
    scores:    Map<string, number>;
}

let activeRound: ActiveRound | null = null;
```

### API Response Types

```typescript
interface TeamResponse {
    walletAddress:  string;
    tokenId:        number;
    formation:      "4-3-3" | "4-4-2" | "3-5-2";
    stickerIds:     number[];        // length = 11
    captainId:      number;
    seasonPoints:   number;
}

interface LeagueResponse {
    leagueId:          number;
    creator:           string;
    entryFeeEth:       string;
    prizePoolEth:      string;
    participantCount:  number;
    maxParticipants:   number;
    isPublic:          boolean;
    isFinalized:       boolean;
    accessCode?:       string;
}

interface RankingEntry {
    position:       number;
    walletAddress:  string;
    teamTokenId:    number;
    roundPoints:    number;
    seasonPoints:   number;
}
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Sticker ownership filter is exact

*For any* wallet address and any balance map over token IDs 1–16, the list of displayable stickers should contain exactly the token IDs with balance ≥ 1 — no more, no fewer.

**Validates: Requirements 1.1**

---

### Property 2: Team validation predicate

*For any* selection of sticker IDs and a captain designation, the "save enabled" predicate should return true if and only if: the count of distinct selected IDs equals exactly 11, all IDs are in the range 1–16, and exactly one captain is designated.

**Validates: Requirements 1.2, 1.3, 2.3**

---

### Property 3: Soulbound transfer rejection

*For any* token ID and any pair of addresses `(from, to)` where `from != address(0)`, calling `transferFrom` or `safeTransferFrom` on FantasyTeamNFT should always revert.

**Validates: Requirements 6.7**

---

### Property 4: One team per address invariant

*For any* address that already owns a team token, calling `mintTeam` again should always revert regardless of the team data provided.

**Validates: Requirements 1.6**

---

### Property 5: Team update preserves supply

*For any* address that owns a team token and calls `updateTeam` with valid data, the total supply of FantasyTeamNFT tokens should remain unchanged and the address should still own exactly one token.

**Validates: Requirements 1.7**

---

### Property 6: Formation renders correct position count

*For any* of the three supported formations (4-3-3, 4-4-2, 3-5-2), the rendered positions array should contain exactly 11 slots: 1 goalkeeper, and the defensive/midfield/forward counts matching the formation number exactly.

**Validates: Requirements 2.2**

---

### Property 7: Team metadata round-trip

*For any* valid team (11 sticker IDs in range 1–16, valid formation, valid captain ID), after minting or updating the team on-chain, reading back the stored data via `getTeam` should return exactly the same sticker IDs, formation, and captain ID that were written.

**Validates: Requirements 2.4, 6.1**

---

### Property 8: Captain score multiplier

*For any* set of 11 player scores (including negative values) and any designated captain index, the total fantasy score should equal the sum of all 11 player scores plus an additional 0.5× of the captain's score (i.e., captain contributes 1.5× their raw score).

**Validates: Requirements 2.5, 2.6, 3.9**

---

### Property 9: Match event score accumulation

*For any* sequence of match events (goals, assists, clean sheets, yellow cards, red cards) for a given player, the accumulated point delta should equal the sum of each event's configured score value from `SCORE_CONFIG`, with no clamping or ordering effects.

**Validates: Requirements 3.1, 3.2, 3.3**

---

### Property 10: Sticker balance validation on-chain

*For any* team submission (mint or update) where any of the 11 sticker IDs has a balance of 0 in KickMintAlbum for the caller's address, the transaction should revert.

**Validates: Requirements 1.4, 6.2, 10.2**

---

### Property 11: Token ID range validation

*For any* team submission containing any token ID outside the range [1, 16], the transaction should revert.

**Validates: Requirements 10.1**

---

### Property 12: Public league join requires no ETH

*For any* public league and any caller with a valid team, calling `joinPublicLeague` with 0 ETH should succeed; any league marked `isPublic = true` must never charge an entry fee.

**Validates: Requirements 4.4**

---

### Property 13: League join registration round-trip

*For any* address that successfully joins a league (public or private), querying the league's participant list should include that address. Joining the same league twice should always revert.

**Validates: Requirements 4.5, 10.3**

---

### Property 14: League creation metadata round-trip

*For any* valid league creation parameters (entry fee, max participants, isPublic flag), the stored league data returned by `getLeague` should match the input parameters exactly, and the access code for private leagues should be exactly 8 alphanumeric characters.

**Validates: Requirements 5.1, 5.2**

---

### Property 15: Entry fee exact-match enforcement

*For any* private league with `entryFeeWei = F` where `F > 0`, sending any amount `v < F` should revert; sending `v >= F` with the correct access code should succeed and record the join.

**Validates: Requirements 5.4, 5.6**

---

### Property 16: Prize pool accumulation invariant

*For any* sequence of `N` participants joining a private league each paying `entryFeeWei`, the `prizePool` stored in the contract should equal `N × entryFeeWei` (before platform fee deduction).

**Validates: Requirements 5.7**

---

### Property 17: Prize distribution correctness

*For any* finalized league with prize pool `P` and `N` participants (N ≥ 1), the distributed amounts should satisfy:
- N = 1: first place receives P × 0.95 (after 5% platform fee)
- N = 2: first receives P × 0.95 × 0.80, second receives P × 0.95 × 0.20
- N ≥ 3: first receives P × 0.95 × 0.70, second × 0.20, third × 0.10
The sum of all distributed amounts plus platform fee must equal P.

**Validates: Requirements 5.8, 5.9, 5.10, 6.6**

---

### Property 18: Admin-only function access control

*For any* address that is not the contract owner, calling any admin function (`finalizeleague`, `withdrawFees`, `round/start`, `round/end`) should revert with an authorization error.

**Validates: Requirements 6.4**

---

### Property 19: Prize distribution requires closed round

*For any* league that has not been finalized (round still active or not started), calling `finalizeleague` should revert regardless of the caller.

**Validates: Requirements 10.8**

---

### Property 20: Max participant capacity enforcement

*For any* league at its maximum participant count (e.g., 100), any subsequent `joinLeague` call should revert.

**Validates: Requirements 10.4**

---

### Property 21: Ranking is sorted descending

*For any* list of teams with their scores in a given round or season, the ranking returned by the backend should be sorted in strictly non-increasing order of points (ties may appear in any order among equals).

**Validates: Requirements 7.2, 7.3**

---

### Property 22: EIP-712 signature verification

*For any* wallet address and team payload, a signature generated with the address's private key over the EIP-712 typed data should verify successfully; any alteration to the payload or use of a different private key should cause verification to fail.

**Validates: Requirements 9.2, 9.10**

---

## Error Handling

### Smart Contracts

All revert cases use custom errors (Solidity ≥ 0.8.4) for gas efficiency:

```solidity
// FantasyTeamNFT
error TeamAlreadyExists(address owner);
error InvalidStickerCount(uint256 provided, uint256 required);
error StickerNotOwned(uint256 tokenId, address owner);
error InvalidFormation(uint8 formation);
error TransferNotAllowed();
error RoundActive();
error InvalidTokenIdRange(uint256 tokenId);

// FantasyLeague
error LeagueNotFound(uint256 leagueId);
error AlreadyJoined(uint256 leagueId, address participant);
error WrongAccessCode();
error InsufficientFee(uint256 sent, uint256 required);
error LeagueIsFull(uint256 leagueId);
error LeagueAlreadyFinalized(uint256 leagueId);
error RoundNotClosed();
error NotOwner();
error ETHTransferFailed();
error DirectETHNotAccepted();
```

### Backend

| Scenario | HTTP Status | Response |
|----------|------------|----------|
| Invalid EIP-712 signature | 401 | `{ error: "Invalid signature" }` |
| Wallet has no active team | 404 | `{ error: "No active team found" }` |
| League not found | 404 | `{ error: "League not found" }` |
| Round already active | 409 | `{ error: "Round already active" }` |
| Non-operator calling operator endpoint | 403 | `{ error: "Operator only" }` |
| API-Football timeout | — | Logged, retry on next cron tick |
| Tableland write failure | 500 | `{ error: "Persistence error" }` |

**Simulation mode:** When `API_FOOTBALL_KEY` is absent, the cron generates random score events for a random player each tick. All other logic (scoring formula, ranking, round management) functions identically to live mode.

### Frontend

- Wallet not connected → show RainbowKit connect prompt (reuses existing pattern).
- Zero sticker balance → show "Compre pacotes na aba Mercado" message.
- Contract transaction rejected by user → show dismissable error toast.
- Contract revert (e.g., insufficient fee, already joined) → decode revert reason from viem and display human-readable message.
- Round active during team edit → show non-blocking warning banner; edit form becomes read-only.

---

## Testing Strategy

### Unit Tests (Jest + ts-jest for backend; Hardhat/Mocha for contracts)

Unit tests cover specific scenarios and integration points:

**Backend:**
- `calculateFantasyScore(playerScores, captainIndex)` — specific examples with known inputs/outputs.
- `verifyEIP712Signature(address, message, signature)` — valid and invalid signatures.
- Simulation mode generates events when `API_FOOTBALL_KEY` is empty.
- API-Football error does not crash the cron scheduler.
- Round start/end state transitions follow correct sequence.

**Contracts:**
- Deploy `FantasyTeamNFT` and `FantasyLeague` with mock `KickMintAlbum`.
- `mintTeam` succeeds for valid team; reverts for duplicate address.
- `updateTeam` reverts when round is active.
- `joinPrivateLeague` with correct/incorrect code and exact/insufficient ETH.
- `finalizeleague` with 1, 2, and 3+ participants.
- Failed ETH transfer moves amount to `pendingClaims`.
- Reentrancy guard blocks reentrant join/finalize calls.

### Property-Based Tests (fast-check for backend/frontend logic; Hardhat property tests for contracts)

Property tests are configured with a minimum of **100 iterations** each. Each test references its design property via a comment tag:

```
// Feature: fantasy-game, Property N: <property text>
```

**PBT library choices:**
- Backend/frontend logic: [fast-check](https://fast-check.io/) (TypeScript)
- Contract invariants: Hardhat + fast-check via `@fast-check/jest`

**Properties to implement as PBTs:**

| Property | Test Target | fast-check Arbitraries |
|----------|------------|----------------------|
| P1: Sticker filter | `filterOwnedStickers(balances)` | `fc.record` of 16 booleans |
| P2: Team validation | `isTeamValid(ids, captainIdx)` | `fc.array(fc.integer({min:1, max:16}))`, `fc.integer` |
| P3: Soulbound transfer | FantasyTeamNFT contract | `fc.nat()` for tokenId, address pairs |
| P4: One-team-per-address | FantasyTeamNFT contract | `fc.hexaString` for addresses |
| P5: Update preserves supply | FantasyTeamNFT contract | Valid team generator |
| P6: Formation positions | `getFormationPositions(f)` | `fc.constantFrom("4-3-3", "4-4-2", "3-5-2")` |
| P7: Team metadata round-trip | FantasyTeamNFT contract | Valid team generator |
| P8: Captain multiplier | `calculateFantasyScore(scores, captainIdx)` | `fc.array(fc.integer({min:-10, max:20}))` |
| P9: Event accumulation | `processMatchEvents(events)` | `fc.array` of event objects |
| P10: Sticker balance check | FantasyTeamNFT contract | Mixed valid/zero balance generators |
| P11: Token ID range | FantasyLeague/FantasyTeamNFT contracts | `fc.integer` with out-of-range values |
| P12: Public league free join | FantasyLeague contract | `fc.nat` for leagueId |
| P13: Join registration + uniqueness | FantasyLeague contract | address + leagueId generators |
| P14: League metadata round-trip | FantasyLeague contract | `fc.nat`, `fc.boolean` |
| P15: Entry fee enforcement | FantasyLeague contract | `fc.bigInt` for fee and sent values |
| P16: Prize pool accumulation | FantasyLeague contract | `fc.nat` for participant count |
| P17: Prize distribution math | `distributePrize(pool, n)` | `fc.nat({min:1, max:100})` |
| P18: Access control | FantasyLeague contract | Non-owner address generator |
| P19: Distribution requires closed round | FantasyLeague contract | Pre-finalization state |
| P20: Max capacity | FantasyLeague contract | Fill to capacity then attempt extra join |
| P21: Ranking sort | `sortRanking(entries)` | `fc.array` of ranking entries |
| P22: EIP-712 verification | `verifyTeamSignature(addr, data, sig)` | Random wallets + mutations |

**Unit test balance:** Property tests cover broad input coverage; unit tests focus on:
- Specific revert reasons and error messages
- Integration between backend and Tableland
- Frontend component rendering with mock data
- The simulation mode behavior

### Integration Tests

- Backend against a local Hardhat node with deployed contracts.
- Tableland writes verified by reading back via the read-only endpoint.
- End-to-end round lifecycle: start → score events → end → ranking → prize distribution.

### Frontend Tests (Vitest + React Testing Library)

- `TeamBuilder` renders correct positions for each formation.
- `RankingView` highlights the connected wallet's row.
- Route guard shows connect prompt when wallet is disconnected.
- `LeagueView` disables join button when no public leagues exist.
