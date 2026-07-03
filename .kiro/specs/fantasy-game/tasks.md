# Implementation Plan: KickMint Fantasy Game

## Overview

Extend the KickMint platform with a Web3 fantasy sports game. The implementation is divided into six layers: (1) smart contracts (FantasyTeamNFT + FantasyLeague), (2) Tableland table setup, (3) backend fantasy router + score engine + cron, (4) frontend Fantasy page and sub-components, (5) property-based and unit tests for each layer, and (6) integration wiring. Tasks follow a bottom-up order: contracts → backend → frontend → integration.

---

## Tasks

- [ ] 1. Smart contract foundations — shared types, errors and mock album
  - [ ] 1.1 Create `contracts/contracts/fantasy/IKickMintAlbum.sol` interface
    - Declare `balanceOf(address account, uint256 id)` to mirror the ERC-1155 KickMintAlbum at `0x57C26AFC8422c22cA1f9Ba7eE74faAe31Cbe5021`
    - Used by both `FantasyTeamNFT` and `FantasyLeague` for ownership validation
    - _Requirements: 1.4, 6.2, 10.2_

  - [ ] 1.2 Create `contracts/contracts/fantasy/FantasyErrors.sol` with all custom errors
    - Include `TeamAlreadyExists`, `InvalidStickerCount`, `StickerNotOwned`, `InvalidFormation`, `TransferNotAllowed`, `RoundActive`, `InvalidTokenIdRange` (for FantasyTeamNFT)
    - Include `LeagueNotFound`, `AlreadyJoined`, `WrongAccessCode`, `InsufficientFee`, `LeagueIsFull`, `LeagueAlreadyFinalized`, `RoundNotClosed`, `NotOwner`, `ETHTransferFailed`, `DirectETHNotAccepted` (for FantasyLeague)
    - _Requirements: 6.1–6.8, 10.1–10.8_

  - [ ] 1.3 Create `contracts/contracts/mocks/MockKickMintAlbum.sol` for tests
    - Implement minimal `balanceOf` that returns configurable balances per address per tokenId
    - Expose `setBalance(address, uint256 id, uint256 bal)` helper used only in tests
    - _Requirements: 1.4, 6.2_

- [ ] 2. Implement `FantasyTeamNFT` contract
  - [ ] 2.1 Create `contracts/contracts/fantasy/FantasyTeamNFT.sol`
    - Inherit `ERC721`, `Ownable`, `ReentrancyGuard` from OpenZeppelin
    - Store `TeamData` struct (`uint256[11] stickerIds`, `uint8 formation`, `uint256 captainTokenId`)
    - Add `ownerToTokenId` and `_teams` mappings; `_nextTokenId` counter
    - Implement `mintTeam`: validate 11 distinct sticker IDs in range 1–16, validate formation ∈ {0,1,2}, validate captain is in the team, call `balanceOf` on KickMintAlbum for each ID, mint ERC-721 token (one per address)
    - Implement `updateTeam`: same validations, requires no active round (`roundActive` flag set by operator), updates existing token metadata
    - Implement `getTeam(address)` and `hasTeam(address)` view functions
    - Override `transferFrom`, `safeTransferFrom`, `approve`, `setApprovalForAll` to revert with `TransferNotAllowed()` (soulbound)
    - Add `setRoundActive(bool)` operator function (onlyOwner)
    - _Requirements: 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.4, 6.1, 6.2, 6.7, 10.1_

  - [ ]* 2.2 Write property test for soulbound transfer rejection (Property 3)
    - **Property 3: Soulbound transfer rejection**
    - **Validates: Requirements 6.7**
    - File: `contracts/test/fantasy/FantasyTeamNFT.property.test.ts`
    - Use `fc.nat()` for tokenId and address-pair generators
    - Run 100 iterations; assert every `transferFrom` / `safeTransferFrom` reverts with `TransferNotAllowed`

  - [ ]* 2.3 Write property test for one-team-per-address invariant (Property 4)
    - **Property 4: One team per address invariant**
    - **Validates: Requirements 1.6**
    - Same test file as 2.2
    - Use `fc.hexaString` for random addresses; after successful mint, assert second `mintTeam` always reverts

  - [ ]* 2.4 Write property test for team update preserves supply (Property 5)
    - **Property 5: Team update preserves supply**
    - **Validates: Requirements 1.7**
    - Same test file as 2.2
    - After `updateTeam`, assert `totalSupply` unchanged and `ownerOf` still returns same address

  - [ ]* 2.5 Write property test for team metadata round-trip (Property 7)
    - **Property 7: Team metadata round-trip**
    - **Validates: Requirements 2.4, 6.1**
    - Same test file as 2.2
    - Generate valid team (11 IDs in 1–16, valid formation, valid captainId), mint, read back via `getTeam`, assert byte-for-byte equality

  - [ ]* 2.6 Write property test for sticker balance on-chain validation (Property 10)
    - **Property 10: Sticker balance validation on-chain**
    - **Validates: Requirements 1.4, 6.2, 10.2**
    - Same test file as 2.2
    - Generate teams where at least one sticker has balance 0; assert every such `mintTeam` reverts with `StickerNotOwned`

  - [ ]* 2.7 Write property test for token ID range validation (Property 11)
    - **Property 11: Token ID range validation**
    - **Validates: Requirements 10.1**
    - Same test file as 2.2
    - Generate teams containing at least one ID outside [1,16]; assert revert with `InvalidTokenIdRange`

- [ ] 3. Implement `FantasyLeague` contract
  - [ ] 3.1 Create `contracts/contracts/fantasy/FantasyLeague.sol`
    - Inherit `ERC721`, `Ownable`, `ReentrancyGuard` from OpenZeppelin
    - Store `League` and `Participant` structs per the design storage spec
    - Add `leagues`, `leagueParticipants`, `hasJoined`, `pendingClaims`, `accumulatedPlatformFees`, `_nextLeagueId` mappings/variables
    - Implement `createLeague(entryFeeWei, maxParticipants, isPublic)`: generate deterministic 8-char alphanumeric `accessCode` from `keccak256(blockhash + leagueId)`, mint ERC-721 to creator, emit `LeagueCreated`
    - Implement `joinPublicLeague(leagueId)`: validate public, not full, not already joined, validate sticker ownership via KickMintAlbum, register participant, emit `ParticipantJoined`
    - Implement `joinPrivateLeague(leagueId, accessCode)` payable: validate access code, validate ETH >= entryFee, add to prizePool, same participant checks, emit `ParticipantJoined`
    - Implement `finalizeleague(leagueId, rankedWinners)` onlyOwner nonReentrant: require league not finalized, deduct 5% platform fee, distribute prizes (70/20/10, 80/20, or 100% rules), push ETH via `call`, on failure push to `pendingClaims`, emit `PrizeDistributed`
    - Implement `claimPrize()` nonReentrant: transfer `pendingClaims[msg.sender]` to caller, emit `PrizeClaimAvailable`
    - Implement `withdrawFees()` onlyOwner nonReentrant: transfer `accumulatedPlatformFees` to owner
    - Implement `getLeague(leagueId)` view function
    - Override `receive()` and `fallback()` to revert with `DirectETHNotAccepted`
    - _Requirements: 4.1–4.5, 5.1–5.12, 6.3–6.6, 6.8, 10.1–10.8_

  - [ ]* 3.2 Write property test for public league free join (Property 12)
    - **Property 12: Public league join requires no ETH**
    - **Validates: Requirements 4.4**
    - File: `contracts/test/fantasy/FantasyLeague.property.test.ts`
    - Use `fc.nat` for leagueId variants; assert `joinPublicLeague` with `value: 0n` always succeeds for valid callers

  - [ ]* 3.3 Write property test for join registration and uniqueness (Property 13)
    - **Property 13: League join registration round-trip**
    - **Validates: Requirements 4.5, 10.3**
    - Same test file as 3.2
    - After join, assert address in `leagueParticipants`; second join attempt reverts with `AlreadyJoined`

  - [ ]* 3.4 Write property test for league creation metadata round-trip (Property 14)
    - **Property 14: League creation metadata round-trip**
    - **Validates: Requirements 5.1, 5.2**
    - Same test file as 3.2
    - Generate random `(entryFee, maxParticipants, isPublic)`, create league, call `getLeague`, assert all fields match; assert private access code is 8 alphanumeric chars

  - [ ]* 3.5 Write property test for entry fee exact-match enforcement (Property 15)
    - **Property 15: Entry fee exact-match enforcement**
    - **Validates: Requirements 5.4, 5.6**
    - Same test file as 3.2
    - Use `fc.bigInt` for fee and sent values; sending `v < F` reverts with `InsufficientFee`; `v >= F` with correct code succeeds

  - [ ]* 3.6 Write property test for prize pool accumulation invariant (Property 16)
    - **Property 16: Prize pool accumulation invariant**
    - **Validates: Requirements 5.7**
    - Same test file as 3.2
    - Use `fc.nat` for participant count N; assert `prizePool == N × entryFeeWei` after N joins

  - [ ]* 3.7 Write property test for prize distribution correctness (Property 17)
    - **Property 17: Prize distribution correctness**
    - **Validates: Requirements 5.8, 5.9, 5.10, 6.6**
    - Same test file as 3.2
    - Use `fc.nat({min:1, max:100})` for N; verify distributed amounts + platform fee sum == prizePool for all N cases

  - [ ]* 3.8 Write property test for admin-only access control (Property 18)
    - **Property 18: Admin-only function access control**
    - **Validates: Requirements 6.4**
    - Same test file as 3.2
    - Generate non-owner addresses; assert `finalizeleague`, `withdrawFees` revert for non-owner

  - [ ]* 3.9 Write property test for distribution requires closed round (Property 19)
    - **Property 19: Prize distribution requires closed round**
    - **Validates: Requirements 10.8**
    - Same test file as 3.2
    - Attempt `finalizeleague` before any round is closed; assert revert with `RoundNotClosed`

  - [ ]* 3.10 Write property test for max participant capacity (Property 20)
    - **Property 20: Max participant capacity enforcement**
    - **Validates: Requirements 10.4**
    - Same test file as 3.2
    - Fill league to `maxParticipants`, then attempt extra join; assert revert with `LeagueIsFull`

- [ ] 4. Checkpoint — Contract tests pass
  - Ensure all Hardhat tests pass: `npx hardhat test contracts/test/fantasy/`. Ask the user if any test is failing or unclear.

- [ ] 5. Tableland table setup script
  - [ ] 5.1 Create `backend/scripts/create-fantasy-tables.mjs`
    - Create the four fantasy tables on Sepolia Tableland using the `@tableland/sdk` Database signer pattern already in `backend/src/index.js`
    - Tables: `fantasy_teams`, `fantasy_leagues`, `fantasy_rounds`, `fantasy_round_scores` with exact schemas from the design
    - Print and persist returned table names (include chain suffix) to `backend/src/fantasyTableNames.json` for use by the router
    - Guard with `if (tableNames already exist) skip` logic to make the script idempotent
    - _Requirements: 9.1_

  - [ ]* 5.2 Write unit test for table creation idempotency
    - File: `backend/tests/fantasy/tableSetup.test.js`
    - Mock `@tableland/sdk` Database; run script twice; assert `CREATE TABLE` is only called when the JSON file is absent
    - _Requirements: 9.1_

- [ ] 6. Backend — EIP-712 verifier utility
  - [ ] 6.1 Create `backend/src/fantasy/eip712.js`
    - Implement `verifyTeamSignature(address, teamPayload, signature)` using ethers v6 `verifyTypedData`
    - Domain: `{ name: "KickMintFantasy", version: "1", chainId: 11155111 }`
    - Types: `TeamUpdate { walletAddress, stickerIds, formation, captainId, nonce, timestamp }`
    - Return boolean; throw structured error on malformed input
    - _Requirements: 9.2, 9.10_

  - [ ]* 6.2 Write property test for EIP-712 signature verification (Property 22)
    - **Property 22: EIP-712 signature verification**
    - **Validates: Requirements 9.2, 9.10**
    - File: `backend/tests/fantasy/eip712.property.test.js`
    - Use `fast-check` with `fc.hexaString` for random wallets and `fc.record` for payload mutations
    - Assert valid signature over unmodified payload verifies; any single-field mutation fails

- [ ] 7. Backend — Score engine extensions
  - [ ] 7.1 Create `backend/src/fantasy/scoreEngine.js`
    - Implement `calculateFantasyScore(playerScores, captainIndex)`: sum 11 scores; multiply captain's raw score by 1.5; no clamping (negatives allowed)
    - Implement `processFantasyMatchEvents(events, roundScores)`: iterate events, map `api_player_id` to scores using `SCORE_CONFIG`, accumulate into `roundScores` Map
    - Export both functions
    - _Requirements: 2.5, 2.6, 3.1, 3.2, 3.3_

  - [ ]* 7.2 Write property test for captain score multiplier (Property 8)
    - **Property 8: Captain score multiplier**
    - **Validates: Requirements 2.5, 2.6, 3.9**
    - File: `backend/tests/fantasy/scoreEngine.property.test.js`
    - Use `fc.array(fc.integer({min:-10, max:20}), {minLength:11, maxLength:11})` and `fc.integer({min:0, max:10})` for captain index
    - Assert `total === sum(all) + 0.5 * captain` for all inputs including negative captain scores

  - [ ]* 7.3 Write property test for match event score accumulation (Property 9)
    - **Property 9: Match event score accumulation**
    - **Validates: Requirements 3.1, 3.2, 3.3**
    - Same test file as 7.2
    - Use `fc.array` of event objects with random `type`/`detail` fields; assert accumulated delta equals sum of each event's SCORE_CONFIG value with no ordering dependency

- [ ] 8. Backend — Fantasy router
  - [ ] 8.1 Create `backend/src/fantasy/fantasyRouter.js` with all 9 REST endpoints
    - `POST /api/fantasy/team`: validate EIP-712 signature, upsert `fantasy_teams` row in Tableland; return team data
    - `GET /api/fantasy/team/:walletAddress`: read from `fantasy_teams`; return `TeamResponse`
    - `POST /api/fantasy/league`: validate EIP-712 signature, insert `fantasy_leagues` row; return `LeagueResponse`
    - `POST /api/fantasy/league/:leagueId/join`: validate EIP-712, verify team exists in `fantasy_teams`, insert participant record
    - `GET /api/fantasy/league/:leagueId`: read `fantasy_leagues`; return `LeagueResponse`
    - `GET /api/fantasy/ranking/:leagueId`: aggregate `fantasy_round_scores` for season totals; return sorted `RankingEntry[]`
    - `GET /api/fantasy/ranking/:leagueId/round/:roundId`: read `fantasy_round_scores` for given round; return sorted `RankingEntry[]`
    - `POST /api/fantasy/round/start`: operator auth (verify sender == OPERATOR_ADDRESS), insert `fantasy_rounds` row with status `active`, set in-memory `activeRound`
    - `POST /api/fantasy/round/end`: operator auth, flush `activeRound.scores` to `fantasy_round_scores`, set round status `closed`, call `FantasyLeague.finalizeleague` via ethers signer for finished leagues
    - Sanitize all string parameters with regex allow-list before use in Tableland queries
    - _Requirements: 7.5, 7.6, 9.2–9.10_

  - [ ] 8.2 Mount fantasy router in `backend/src/index.js`
    - `const fantasyRouter = require('./fantasy/fantasyRouter'); app.use(fantasyRouter);`
    - Extend `TABLES` constant with fantasy table names loaded from `fantasyTableNames.json`
    - _Requirements: 8.1_

  - [ ]* 8.3 Write unit tests for fantasy router endpoints
    - File: `backend/tests/fantasy/fantasyRouter.test.js`
    - Mock Tableland Database, ethers Wallet, and eip712 module
    - Test: valid EIP-712 signature → 200; invalid signature → 401; missing team → 404; duplicate round start → 409; non-operator round/end → 403
    - _Requirements: 9.2, 9.7, 9.10_

- [ ] 9. Backend — Cron extension for fantasy scoring
  - [ ] 9.1 Extend `backend/src/index.js` cron to feed `activeRound` scores
    - After `processMatchEvents` accumulates per-player points, if `activeRound` is set, iterate every registered team in `fantasy_teams`, compute `calculateFantasyScore` for that round, update `activeRound.scores` map
    - Add a secondary cron `*/1 * * * *` that flushes `activeRound.scores` to `fantasy_round_scores` Tableland table (upsert) if an active round exists
    - _Requirements: 3.4, 3.5, 3.7, 7.9_

  - [ ]* 9.2 Write unit test for simulation mode fantasy scoring
    - File: `backend/tests/fantasy/cron.test.js`
    - Mock `fetchLiveMatches` in simulation mode; verify that `activeRound.scores` accumulates points and Tableland upsert is called
    - _Requirements: 3.6_

- [ ] 10. Checkpoint — Backend tests pass
  - Run `npm test` in `backend/`. Ensure all unit and property tests pass. Ask the user if any test fails or if the Tableland table names need updating.

- [ ] 11. Frontend — Core types and contract hooks
  - [ ] 11.1 Create `frontend/lib/fantasyTypes.ts`
    - Define TypeScript interfaces: `TeamResponse`, `LeagueResponse`, `RankingEntry`, `ActiveRound`, formation union type `"4-3-3" | "4-4-2" | "3-5-2"`
    - _Requirements: 8.4_

  - [ ] 11.2 Create `frontend/lib/fantasyContracts.ts`
    - Export `FANTASY_TEAM_NFT_ADDRESS`, `FANTASY_LEAGUE_ADDRESS` constants (initially empty strings, filled after deploy)
    - Export `fantasyTeamNFTAbi` and `fantasyLeagueAbi` (import from Hardhat artifacts)
    - Export wagmi-compatible read/write hook configs for: `mintTeam`, `updateTeam`, `getTeam`, `hasTeam`, `joinPublicLeague`, `joinPrivateLeague`, `createLeague`
    - _Requirements: 8.4_

  - [ ] 11.3 Create `frontend/lib/eip712Client.ts`
    - Implement `signTeamPayload(walletClient, payload)` using viem `signTypedData` with same domain/types as backend `eip712.js`
    - _Requirements: 9.2_

- [ ] 12. Frontend — `filterOwnedStickers` utility
  - [ ] 12.1 Create `frontend/lib/fantasyUtils.ts`
    - Implement `filterOwnedStickers(balances: Record<number, bigint>): number[]`: return sorted array of token IDs 1–16 with `balances[id] >= 1n`
    - Implement `getFormationPositions(formation: string): { role: string; slot: number }[]`: return array of 11 position objects matching formation layout
    - Implement `isTeamValid(ids: number[], captainId: number): boolean`: return true iff exactly 11 distinct IDs all in [1,16] and captainId is in ids
    - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3_

  - [ ]* 12.2 Write property test for sticker ownership filter (Property 1)
    - **Property 1: Sticker ownership filter is exact**
    - **Validates: Requirements 1.1**
    - File: `frontend/__tests__/fantasyUtils.property.test.ts`
    - Use `fc.record` of 16 booleans mapped to `bigint` balances; assert returned IDs === IDs with balance ≥ 1

  - [ ]* 12.3 Write property test for team validation predicate (Property 2)
    - **Property 2: Team validation predicate**
    - **Validates: Requirements 1.2, 1.3, 2.3**
    - Same test file as 12.2
    - Use `fc.array(fc.integer({min:1, max:16}))` and `fc.integer`; assert `isTeamValid` returns true iff exactly 11 distinct IDs in range and captainId is included

  - [ ]* 12.4 Write property test for formation position count (Property 6)
    - **Property 6: Formation renders correct position count**
    - **Validates: Requirements 2.2**
    - Same test file as 12.2
    - Use `fc.constantFrom("4-3-3", "4-4-2", "3-5-2")`; assert exactly 11 positions returned, with 1 goalkeeper and correct defender/mid/forward split

- [ ] 13. Frontend — `FootballField` and `TeamBuilder` components
  - [ ] 13.1 Create `frontend/components/fantasy/FootballField.tsx`
    - Render SVG/div-based football pitch with 11 draggable/clickable position slots
    - Accept `formation: string`, `positions: { slot: number; playerId?: number }[]`, `onPositionClick(slot: number): void` props
    - Render each slot using the existing `NFTCard` component when a player is assigned
    - Apply glassmorphism styling consistent with the existing KickMint UI
    - _Requirements: 2.2, 8.5_

  - [ ] 13.2 Create `frontend/components/fantasy/TeamBuilder.tsx`
    - Read connected wallet's ERC-1155 balances via `useReadContract` for all token IDs 1–16 on KickMintAlbum
    - Call `filterOwnedStickers` to derive available sticker list
    - Render formation selector (3 buttons: 4-3-3, 4-4-2, 3-5-2), `FootballField`, sticker picker sidebar
    - Maintain local state: `selectedIds`, `formation`, `captainId`
    - Call `isTeamValid` to enable/disable "Save Team" button
    - On save: call `signTeamPayload`, call `FantasyTeamNFT.mintTeam` or `updateTeam` via `useWriteContract`, then POST `/api/fantasy/team` with signature
    - Show read-only banner when a round is active (from `/api/fantasy/round/status`)
    - Show error toast on contract revert; decode revert reason via viem
    - _Requirements: 1.1–1.9, 2.1–2.4, 8.2, 8.3, 8.4, 8.5_

- [ ] 14. Frontend — League and Ranking components
  - [ ] 14.1 Create `frontend/components/fantasy/LeagueCard.tsx`
    - Display league name, prize pool (ETH), participant count / max, entry fee, status badge (open / finalized)
    - Show "Join" button; disable when `participantCount >= maxParticipants` or `isFinalized`
    - Accept `league: LeagueResponse` and `onJoin(): void` props
    - _Requirements: 4.3, 5.2_

  - [ ] 14.2 Create `frontend/components/fantasy/LeagueView.tsx`
    - Fetch public leagues from `GET /api/fantasy/league?type=public` on mount
    - Render list of `LeagueCard` components; show empty-state when no public leagues
    - Provide "Create Private League" form: entry fee (ETH), max participants, submit calls `FantasyLeague.createLeague` then POST `/api/fantasy/league`
    - Provide "Join Private League" form: access code input, submit calls `joinPrivateLeague` with ETH value
    - _Requirements: 4.1–4.5, 5.1–5.7, 8.6_

  - [ ] 14.3 Create `frontend/components/fantasy/RankingRow.tsx`
    - Render rank position, wallet address (truncated), team token ID, round points, season points
    - Highlight row with accent color when `walletAddress === connectedAddress`
    - _Requirements: 7.7_

  - [ ] 14.4 Create `frontend/components/fantasy/RankingView.tsx`
    - Render two-tab layout: "Rodada Atual" and "Temporada"
    - Fetch ranking data from backend on mount and every 60 seconds via `setInterval`
    - Render list of `RankingRow` components sorted by points descending
    - Accept `leagueId: number` prop
    - _Requirements: 7.1–7.4, 7.7_

- [ ] 15. Frontend — Fantasy page and navigation integration
  - [ ] 15.1 Create `frontend/app/fantasy/page.tsx` (or `pages/fantasy.tsx` matching project router)
    - Render sub-navigation tabs: "Meu Time", "Ligas", "Ranking"
    - Conditionally render `TeamBuilder`, `LeagueView`, or `RankingView` based on active tab
    - Show RainbowKit connect prompt when wallet not connected
    - Show "Compre pacotes" message when wallet connected but sticker balance is zero
    - _Requirements: 8.2, 8.3, 8.6_

  - [ ] 15.2 Add "Fantasy" entry to the existing `BottomNav` component
    - Import and add nav item with a trophy/ball icon pointing to `/fantasy`
    - Preserve existing nav items and glassmorphism styling
    - _Requirements: 8.1_

- [ ] 16. Frontend — Component tests
  - [ ]* 16.1 Write Vitest unit tests for `TeamBuilder`
    - File: `frontend/__tests__/TeamBuilder.test.tsx`
    - Test: correct positions rendered per formation; Save button disabled with < 11 players; round-active banner shown; RainbowKit prompt shown when disconnected
    - _Requirements: 1.2, 1.3, 1.9, 2.2, 8.2_

  - [ ]* 16.2 Write Vitest unit tests for `RankingView`
    - File: `frontend/__tests__/RankingView.test.tsx`
    - Test: connected wallet row highlighted; Rodada/Temporada tab switch fetches correct endpoint; polling interval triggers re-fetch
    - _Requirements: 7.1, 7.4, 7.7_

  - [ ]* 16.3 Write Vitest unit tests for `LeagueView`
    - File: `frontend/__tests__/LeagueView.test.tsx`
    - Test: empty state message when no public leagues; Join button disabled when league full; Create form submits correct payload
    - _Requirements: 4.3, 8.6_

- [ ] 17. Checkpoint — Frontend tests pass
  - Run `npx vitest run` in `frontend/`. Ensure all component and utility tests pass. Ask the user if any test is failing.

- [ ] 18. Integration wiring and end-to-end validation
  - [ ] 18.1 Write Hardhat deploy script `contracts/scripts/deployFantasy.ts`
    - Deploy `FantasyTeamNFT(kickMintAlbumAddress)` and `FantasyLeague(kickMintAlbumAddress)`
    - Print deployed addresses; update `frontend/lib/fantasyContracts.ts` address constants
    - _Requirements: 6.1, 6.3, 6.8_

  - [ ] 18.2 Write integration test for full round lifecycle
    - File: `backend/tests/fantasy/integration.test.js`
    - Spin up local Hardhat node, deploy both contracts, run create-fantasy-tables script against local Tableland emulator
    - Execute: mint team → register in backend → start round → simulate 3 score events → end round → verify `fantasy_round_scores` populated → verify ranking endpoint returns sorted results
    - _Requirements: 3.1–3.9, 7.1–7.6, 9.1–9.10_

  - [ ]* 18.3 Write property test for ranking sort correctness (Property 21)
    - **Property 21: Ranking is sorted descending**
    - **Validates: Requirements 7.2, 7.3**
    - File: `backend/tests/fantasy/ranking.property.test.js`
    - Use `fc.array(fc.record({ walletAddress: fc.hexaString(), roundPoints: fc.integer(), seasonPoints: fc.integer() }))` 
    - Assert returned ranking array is non-increasing by `roundPoints` (and by `seasonPoints` for season tab)

- [ ] 19. Final checkpoint — All tests pass
  - Run full test suite: `npx hardhat test` in `contracts/`, `npm test` in `backend/`, `npx vitest run` in `frontend/`.
  - Ensure all tests pass. Ask the user if any test fails or if contract addresses need updating.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP iteration
- Each task references specific requirements for full traceability
- Property-based tests use a minimum of 100 iterations each and are tagged with `// Feature: fantasy-game, Property N`
- Tableland table names include the chain suffix (11155111 for Sepolia) and will be known only after running `create-fantasy-tables.mjs`
- Smart contracts use Solidity custom errors (≥ 0.8.4) for gas-efficient reverts
- `FantasyTeamNFT` is soulbound: all transfers except mint (from == address(0)) revert
- Backend EIP-712 domain matches frontend viem `signTypedData` domain exactly
- Simulation mode (no API key) preserves all fantasy scoring logic with random events
- Contract addresses must be filled in `frontend/lib/fantasyContracts.ts` after deployment (task 18.1)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8", "3.9", "3.10", "5.1"] },
    { "id": 3, "tasks": ["5.2", "6.1", "7.1"] },
    { "id": 4, "tasks": ["6.2", "7.2", "7.3", "8.1"] },
    { "id": 5, "tasks": ["8.2", "8.3", "9.1"] },
    { "id": 6, "tasks": ["9.2", "11.1"] },
    { "id": 7, "tasks": ["11.2", "11.3", "12.1"] },
    { "id": 8, "tasks": ["12.2", "12.3", "12.4", "13.1"] },
    { "id": 9, "tasks": ["13.2", "14.1"] },
    { "id": 10, "tasks": ["14.2", "14.3", "14.4", "16.1"] },
    { "id": 11, "tasks": ["15.1", "15.2", "16.2", "16.3"] },
    { "id": 12, "tasks": ["18.1"] },
    { "id": 13, "tasks": ["18.2", "18.3"] }
  ]
}
```
