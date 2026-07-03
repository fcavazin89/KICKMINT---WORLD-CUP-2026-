require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cron = require("node-cron");
const axios = require("axios");
const { Database } = require("@tableland/sdk");
const { Wallet, JsonRpcProvider, ethers } = require("ethers");

const app = express();
app.use(cors());
app.use(express.json());

// ── Config ─────────────────────────────────────────────────────────────────
const API_FOOTBALL_KEY = process.env.API_FOOTBALL_KEY || "";
const PORT             = process.env.PORT || 9001;
const PRIVATE_KEY      = process.env.PRIVATE_KEY || "";
const RPC_URL          = process.env.SEPOLIA_RPC_URL ||
                         "https://sepolia.infura.io/v3/19df59c1545243db8682aff0f783a032";

// ── Album Creator Marketplace — Tableland tables (77.1) ────────────────────
const TABLES = {
  players:     process.env.TABLELAND_PLAYERS_TABLE     || "kickmint_players_11155111_2067",
  leaderboard: process.env.TABLELAND_LEADERBOARD_TABLE || "kickmint_leaderboard_11155111_2065",
  packs:       process.env.TABLELAND_PACKS_TABLE       || "kickmint_packs_11155111_2066",
  albums:      process.env.TABLELAND_ALBUMS_TABLE      || "",
  listings:    process.env.TABLELAND_LISTINGS_TABLE    || "",
};

// ── Album Creator Marketplace — Contract addresses (8.1) ───────────────────
const ALBUM_FACTORY_ADDRESS = process.env.ALBUM_FACTORY_ADDRESS || "";
const MARKETPLACE_ADDRESS   = process.env.MARKETPLACE_ADDRESS   || "";

// Tableland read-only (no signer needed for SELECT)
const dbReadOnly = new Database({ baseUrl: "https://testnets.tableland.network/api/v1" });

// Tableland write (needs signer for INSERT/UPDATE)
let dbWrite = null;
if (PRIVATE_KEY) {
  const provider = new JsonRpcProvider(RPC_URL);
  const wallet   = new Wallet(PRIVATE_KEY, provider);
  dbWrite = new Database({ signer: wallet });
} else {
  console.warn("⚠️  PRIVATE_KEY not set — Tableland writes disabled (read-only mode)");
}

const SCORE_CONFIG = {
  GOAL:         parseInt(process.env.SCORE_GOAL         || "5"),
  ASSIST:       parseInt(process.env.SCORE_ASSIST       || "3"),
  CLEAN_SHEET:  parseInt(process.env.SCORE_CLEAN_SHEET  || "2"),
  YELLOW_CARD:  parseInt(process.env.SCORE_YELLOW_CARD  || "-1"),
  RED_CARD:     parseInt(process.env.SCORE_RED_CARD     || "-3"),
};

// In-memory cache so we don't hit Tableland on every request
let playersCache = {};
let cacheTs = 0;
const CACHE_TTL = 30_000; // 30s

// ── Album Creator Marketplace — ABIs (minimal) ─────────────────────────────

const ALBUM_FACTORY_ABI = [
  "event AlbumCreated(address indexed creator, address indexed albumContract, string name)",
  "function isKickMintAlbum(address) view returns (bool)",
];

const MARKETPLACE_ABI = [
  "event Listed(uint256 indexed listingId, address indexed seller, address albumContract, uint256 tokenId, uint256 price)",
  "event Sold(uint256 indexed listingId, address indexed purchaser, uint256 price)",
  "event Cancelled(uint256 indexed listingId)",
];

const ALBUM_TEMPLATE_ABI = [
  "function packPrice() view returns (uint256)",
  "function stickersPerPack() view returns (uint256)",
];

// ── Event Listeners Setup (8.1) ────────────────────────────────────────────

function setupEventListeners() {
  if (!PRIVATE_KEY || !ALBUM_FACTORY_ADDRESS || !MARKETPLACE_ADDRESS) {
    console.warn("⚠️  Album Creator Marketplace listeners disabled (missing env vars)");
    return;
  }

  const provider = new JsonRpcProvider(RPC_URL);
  const wallet = new Wallet(PRIVATE_KEY, provider);

  const albumFactoryContract = new ethers.Contract(ALBUM_FACTORY_ADDRESS, ALBUM_FACTORY_ABI, wallet);
  const marketplaceContract = new ethers.Contract(MARKETPLACE_ADDRESS, MARKETPLACE_ABI, wallet);

  // 8.2 — AlbumCreated → INSERT into albums table
  albumFactoryContract.on("AlbumCreated", async (creator, albumContract, name, event) => {
    try {
      const albumInstance = new ethers.Contract(albumContract, ALBUM_TEMPLATE_ABI, provider);
      const packPrice = await albumInstance.packPrice();
      const stickersPerPack = await albumInstance.stickersPerPack();
      const now = new Date().toISOString();

      if (dbWrite && TABLES.albums) {
        const stmt = dbWrite.prepare(`
          INSERT OR IGNORE INTO ${TABLES.albums}
            (contract_address, creator_address, name, pack_price, stickers_per_pack, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        await stmt.bind(albumContract, creator, name, packPrice.toString(), Number(stickersPerPack), now).run();
        console.log(`📀 Tableland: album ${name} indexed (${albumContract.slice(0, 10)}...)`);
      }
    } catch (err) {
      console.error("❌ AlbumCreated listener error:", err.message);
    }
  });

  // 8.3 — Listed → INSERT into listings table
  marketplaceContract.on("Listed", async (listingId, seller, albumContract, tokenId, price) => {
    try {
      const now = new Date().toISOString();
      if (dbWrite && TABLES.listings) {
        const stmt = dbWrite.prepare(`
          INSERT OR IGNORE INTO ${TABLES.listings}
            (listing_id, seller_address, album_contract, token_id, price, status, created_at)
          VALUES (?, ?, ?, ?, ?, 'active', ?)
        `);
        await stmt.bind(Number(listingId), seller, albumContract, Number(tokenId), price.toString(), now).run();
        console.log(`📋 Tableland: listing #${listingId} indexed`);
      }
    } catch (err) {
      console.error("❌ Listed listener error:", err.message);
    }
  });

  // 8.4 — Sold → UPDATE listings table
  marketplaceContract.on("Sold", async (listingId, purchaser, price) => {
    try {
      const now = new Date().toISOString();
      if (dbWrite && TABLES.listings) {
        const stmt = dbWrite.prepare(`
          UPDATE ${TABLES.listings} SET status = 'sold', sold_at = ? WHERE listing_id = ?
        `);
        await stmt.bind(now, Number(listingId)).run();
        console.log(`💰 Tableland: listing #${listingId} marked as sold`);
      }
    } catch (err) {
      console.error("❌ Sold listener error:", err.message);
    }
  });

  // 8.5 — Cancelled → UPDATE listings table
  marketplaceContract.on("Cancelled", async (listingId) => {
    try {
      if (dbWrite && TABLES.listings) {
        const stmt = dbWrite.prepare(`
          UPDATE ${TABLES.listings} SET status = 'cancelled' WHERE listing_id = ?
        `);
        await stmt.bind(Number(listingId)).run();
        console.log(`🚫 Tableland: listing #${listingId} marked as cancelled`);
      }
    } catch (err) {
      console.error("❌ Cancelled listener error:", err.message);
    }
  });

  console.log(`👂 Album Creator Marketplace listeners active`);
  console.log(`   Factory:   ${ALBUM_FACTORY_ADDRESS}`);
  console.log(`   Marketplace: ${MARKETPLACE_ADDRESS}`);
}

// ── Helpers ──────────────────────────────────────────────────────────────────

async function getPlayers(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && now - cacheTs < CACHE_TTL && Object.keys(playersCache).length > 0) {
    return playersCache;
  }
  try {
    const { results } = await dbReadOnly
      .prepare(`SELECT * FROM ${TABLES.players} ORDER BY api_player_id`)
      .all();

    playersCache = {};
    for (const row of results) {
      playersCache[row.api_player_id] = {
        name:     row.name,
        position: row.position,
        rarity:   row.rarity,
        overall:  row.overall,
        goals:    row.goals,
        assists:  row.assists,
        points:   row.points,
      };
    }
    cacheTs = now;
    console.log(`✅ Tableland: loaded ${results.length} players`);
  } catch (err) {
    console.error("❌ Tableland read error:", err.message);
  }
  return playersCache;
}

async function updatePlayerStats(apiPlayerId, deltaGoals, deltaAssists, deltaPoints) {
  if (!dbWrite) return;
  const now = new Date().toISOString();
  try {
    const stmt = dbWrite.prepare(`
      UPDATE ${TABLES.players}
      SET goals     = goals     + ?,
          assists   = assists   + ?,
          points    = points    + ?,
          updated_at = ?
      WHERE api_player_id = ?
    `);
    await stmt.bind(deltaGoals, deltaAssists, deltaPoints, now, apiPlayerId).run();

    // Bust cache
    cacheTs = 0;
    console.log(`📊 Tableland updated player ${apiPlayerId} +${deltaPoints} pts`);
  } catch (err) {
    console.error("❌ Tableland write error:", err.message);
  }
}

async function upsertWalletScore(walletAddress, deltaPoints, deltaPacks, deltaStickers) {
  if (!dbWrite) return;
  const now = new Date().toISOString();
  try {
    const stmt = dbWrite.prepare(`
      INSERT INTO ${TABLES.leaderboard} (wallet_address, total_points, pack_count, sticker_count, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(wallet_address) DO UPDATE SET
        total_points  = total_points  + excluded.total_points,
        pack_count    = pack_count    + excluded.pack_count,
        sticker_count = sticker_count + excluded.sticker_count,
        updated_at    = excluded.updated_at
    `);
    await stmt.bind(walletAddress, deltaPoints, deltaPacks, deltaStickers, now).run();
    console.log(`🏆 Tableland upserted wallet ${walletAddress.slice(0,8)}...`);
  } catch (err) {
    console.error("❌ Tableland leaderboard error:", err.message);
  }
}

async function recordPackOpen(walletAddress, stickerIds, txHash) {
  if (!dbWrite) return;
  const now = new Date().toISOString();
  try {
    const stmt = dbWrite.prepare(`
      INSERT OR IGNORE INTO ${TABLES.packs} (wallet_address, sticker_ids, tx_hash, opened_at)
      VALUES (?, ?, ?, ?)
    `);
    await stmt.bind(walletAddress, JSON.stringify(stickerIds), txHash, now).run();
    // Update leaderboard: +N stickers, +1 pack
    await upsertWalletScore(walletAddress, 0, 1, stickerIds.length);
  } catch (err) {
    console.error("❌ Tableland pack record error:", err.message);
  }
}

// ── Football API integration ──────────────────────────────────────────────────

async function processMatchEvents(events) {
  const players = await getPlayers();

  for (const event of events) {
    const apiId  = event.player?.id;
    const type   = event.type;
    const detail = event.detail;
    if (!apiId || !players[apiId]) continue;

    if (type === "Goal") {
      await updatePlayerStats(apiId, 1, 0, SCORE_CONFIG.GOAL);
      console.log(`⚽ Gol! ${players[apiId].name} +${SCORE_CONFIG.GOAL}`);
    } else if (type === "Card" && detail === "Yellow Card") {
      await updatePlayerStats(apiId, 0, 0, SCORE_CONFIG.YELLOW_CARD);
    } else if (type === "Card" && detail === "Red Card") {
      await updatePlayerStats(apiId, 0, 0, SCORE_CONFIG.RED_CARD);
    }
  }
}

async function fetchLiveMatches() {
  if (!API_FOOTBALL_KEY) {
    console.log("⚠️  No API key — simulating matchday");
    const players = await getPlayers();
    const ids = Object.keys(players);
    if (!ids.length) return;
    const randomId = parseInt(ids[Math.floor(Math.random() * ids.length)]);
    await updatePlayerStats(randomId, 1, 0, SCORE_CONFIG.GOAL);
    console.log(`⚽ [SIM] ${players[randomId]?.name} fez gol!`);
    return;
  }
  try {
    const res = await axios.get("https://v3.football.api-sports.io/fixtures?live=all", {
      headers: { "x-apisports-key": API_FOOTBALL_KEY },
    });
    for (const fixture of (res.data.response || [])) {
      const ev = await axios.get(
        `https://v3.football.api-sports.io/fixtures/events?fixture=${fixture.fixture.id}`,
        { headers: { "x-apisports-key": API_FOOTBALL_KEY } }
      );
      await processMatchEvents(ev.data.response || []);
    }
  } catch (err) {
    console.error("❌ API-Football error:", err.message);
  }
}

// ── Routes ────────────────────────────────────────────────────────────────────

// Players list (cached from Tableland)
app.get("/api/scores", async (req, res) => {
  const players = await getPlayers();
  res.json(players);
});

// Leaderboard — sorted by points
app.get("/api/leaderboard", async (req, res) => {
  const players = await getPlayers();
  const list = Object.entries(players)
    .map(([id, s]) => ({ id: parseInt(id), ...s }))
    .sort((a, b) => b.points - a.points);
  res.json(list);
});

// Wallet leaderboard from Tableland
app.get("/api/leaderboard/wallets", async (req, res) => {
  try {
    const { results } = await dbReadOnly
      .prepare(`SELECT * FROM ${TABLES.leaderboard} ORDER BY total_points DESC LIMIT 50`)
      .all();
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Wallet score
app.get("/api/scores/:walletAddress", async (req, res) => {
  try {
    const { results } = await dbReadOnly
      .prepare(`SELECT * FROM ${TABLES.leaderboard} WHERE wallet_address = ?`)
      .bind(req.params.walletAddress.toLowerCase())
      .all();
    res.json(results[0] || { total_points: 0, pack_count: 0, sticker_count: 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Register wallet
app.post("/api/wallet/register", async (req, res) => {
  const { walletAddress } = req.body;
  if (!walletAddress) return res.status(400).json({ error: "walletAddress required" });
  await upsertWalletScore(walletAddress.toLowerCase(), 0, 0, 0);
  res.json({ message: "Wallet registered", walletAddress });
});

// Record pack open (called by frontend after PackOpened event)
app.post("/api/pack/record", async (req, res) => {
  const { walletAddress, stickerIds, txHash } = req.body;
  if (!walletAddress || !stickerIds || !txHash) {
    return res.status(400).json({ error: "walletAddress, stickerIds, txHash required" });
  }
  await recordPackOpen(walletAddress.toLowerCase(), stickerIds, txHash);
  res.json({ message: "Pack recorded", txHash });
});

// Wallet pack history
app.get("/api/packs/:walletAddress", async (req, res) => {
  try {
    const { results } = await dbReadOnly
      .prepare(`SELECT * FROM ${TABLES.packs} WHERE wallet_address = ? ORDER BY opened_at DESC LIMIT 20`)
      .bind(req.params.walletAddress.toLowerCase())
      .all();
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Album Creator Marketplace — REST Endpoints (9.1 - 9.4) ─────────────────

// 9.1 — GET /api/albums
app.get("/api/albums", async (req, res) => {
  try {
    if (!TABLES.albums) {
      return res.status(500).json({ error: "Albums table not configured" });
    }
    const { results } = await dbReadOnly
      .prepare(`SELECT * FROM ${TABLES.albums} ORDER BY created_at DESC`)
      .all();
    const enriched = await Promise.all(results.map(async (row) => {
      let isKickMint = false;
      try {
        if (ALBUM_FACTORY_ADDRESS) {
          const provider = new JsonRpcProvider(RPC_URL);
          const factoryContract = new ethers.Contract(ALBUM_FACTORY_ADDRESS, ALBUM_FACTORY_ABI, provider);
          isKickMint = await factoryContract.isKickMintAlbum(row.contract_address);
        }
      } catch {}
      return { ...row, is_kickmint_album: isKickMint };
    }));
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9.2 — GET /api/albums/:creatorAddress
app.get("/api/albums/:creatorAddress", async (req, res) => {
  try {
    if (!TABLES.albums) {
      return res.status(500).json({ error: "Albums table not configured" });
    }
    const { results } = await dbReadOnly
      .prepare(`SELECT * FROM ${TABLES.albums} WHERE creator_address = ? ORDER BY created_at DESC`)
      .bind(req.params.creatorAddress.toLowerCase())
      .all();
    const enriched = await Promise.all(results.map(async (row) => {
      let isKickMint = false;
      try {
        if (ALBUM_FACTORY_ADDRESS) {
          const provider = new JsonRpcProvider(RPC_URL);
          const factoryContract = new ethers.Contract(ALBUM_FACTORY_ADDRESS, ALBUM_FACTORY_ABI, provider);
          isKickMint = await factoryContract.isKickMintAlbum(row.contract_address);
        }
      } catch {}
      return { ...row, is_kickmint_album: isKickMint };
    }));
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9.3 — GET /api/listings
app.get("/api/listings", async (req, res) => {
  try {
    if (!TABLES.listings) {
      return res.status(500).json({ error: "Listings table not configured" });
    }
    let query = `SELECT * FROM ${TABLES.listings} WHERE status = 'active'`;
    const params = [];
    if (req.query.albumContract) {
      query += ` AND album_contract = ?`;
      params.push(req.query.albumContract);
    }
    if (req.query.seller) {
      query += ` AND seller_address = ?`;
      params.push(req.query.seller);
    }
    query += ` ORDER BY created_at DESC`;
    let prepared = dbReadOnly.prepare(query);
    if (params.length > 0) {
      prepared = prepared.bind(...params);
    }
    const { results } = await prepared.all();
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9.4 — GET /api/listings/:listingId
app.get("/api/listings/:listingId", async (req, res) => {
  try {
    if (!TABLES.listings) {
      return res.status(500).json({ error: "Listings table not configured" });
    }
    const { results } = await dbReadOnly
      .prepare(`SELECT * FROM ${TABLES.listings} WHERE listing_id = ?`)
      .bind(parseInt(req.params.listingId))
      .all();
    if (results.length === 0) {
      return res.status(404).json({ error: "Listing not found" });
    }
    res.json(results[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Health check
app.get("/api/health", async (req, res) => {
  const players = await getPlayers();
  res.json({
    status: "ok",
    tableland: {
      leaderboard: TABLES.leaderboard,
      players:     TABLES.players,
      packs:       TABLES.packs,
      albums:      TABLES.albums,
      listings:    TABLES.listings,
      network:     "sepolia",
    },
    albumCreatorMarketplace: {
      albumFactory: ALBUM_FACTORY_ADDRESS || "not configured",
      marketplace:  MARKETPLACE_ADDRESS   || "not configured",
    },
    playersTracked: Object.keys(players).length,
    hasApiKey:   !!API_FOOTBALL_KEY,
    hasWrite:    !!dbWrite,
    mode:        API_FOOTBALL_KEY ? "live" : "simulation",
  });
});

// ── Cron ──────────────────────────────────────────────────────────────────────
cron.schedule("*/30 * * * *", () => {
  console.log("🔄 Fetching live matches...");
  fetchLiveMatches();
});

// ── Boot ──────────────────────────────────────────────────────────────────────
async function boot() {
  console.log(`
⚽  KickMint Backend
🌐  Port:        ${PORT}
🗄️   Tableland:   Sepolia (testnets.tableland.network)
📋  Tables:
    Players:     ${TABLES.players}
    Leaderboard: ${TABLES.leaderboard}
    Packs:       ${TABLES.packs}
    Albums:      ${TABLES.albums || "not configured"}
    Listings:    ${TABLES.listings || "not configured"}
⚡  Mode:        ${API_FOOTBALL_KEY ? "API-Football live" : "Simulation"}
✍️   Writes:      ${dbWrite ? "enabled" : "read-only (no PRIVATE_KEY)"}
  `);

  setupEventListeners();

  // Warm up cache
  await getPlayers(true);
}

app.listen(PORT, () => boot());
