/**
 * create-tables.mjs
 * Deploy Tableland tables on Sepolia testnet (including album-creator-marketplace tables).
 *
 * Usage:
 *   node scripts/create-tables.mjs
 *
 * Requires:
 *   PRIVATE_KEY and SEPOLIA_RPC_URL in backend/.env
 *   OR pass them as env vars directly.
 */

import { Database } from "@tableland/sdk";
import { Wallet, getDefaultProvider } from "ethers";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath   = join(__dirname, "..", ".env");

// ── Load .env manually (no dotenv dependency needed) ────────────────────────
function loadEnv(path) {
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    out[key] = val;
  }
  return out;
}

const env = { ...loadEnv(envPath), ...process.env };

const PRIVATE_KEY   = env.PRIVATE_KEY;
const PROVIDER_URL  = env.SEPOLIA_RPC_URL || "https://rpc.ankr.com/eth_sepolia";
const CHAIN         = "sepolia";

if (!PRIVATE_KEY) {
  console.error("❌  PRIVATE_KEY not set in backend/.env");
  process.exit(1);
}

// ── Setup provider + signer ─────────────────────────────────────────────────
const provider = getDefaultProvider(PROVIDER_URL);
const wallet   = new Wallet(PRIVATE_KEY, provider);
console.log(`🔑  Wallet: ${wallet.address}`);
console.log(`🌐  Chain:  ${CHAIN} (Sepolia)`);
console.log();

// ── Connect Tableland ────────────────────────────────────────────────────────
const db = new Database({ signer: wallet });

// ── Table schemas ────────────────────────────────────────────────────────────
const TABLES = [
  {
    key:    "leaderboard",
    prefix: "kickmint_leaderboard",
    sql: `CREATE TABLE kickmint_leaderboard (
      id             integer   PRIMARY KEY,
      wallet_address text      NOT NULL UNIQUE,
      total_points   integer   NOT NULL DEFAULT 0,
      pack_count     integer   NOT NULL DEFAULT 0,
      sticker_count  integer   NOT NULL DEFAULT 0,
      updated_at     text      NOT NULL DEFAULT ''
    )`,
  },
  {
    key:    "players",
    prefix: "kickmint_players",
    sql: `CREATE TABLE kickmint_players (
      id             integer   PRIMARY KEY,
      api_player_id  integer   NOT NULL UNIQUE,
      name           text      NOT NULL DEFAULT '',
      position       text      NOT NULL DEFAULT '',
      rarity         text      NOT NULL DEFAULT '',
      overall        integer   NOT NULL DEFAULT 0,
      goals          integer   NOT NULL DEFAULT 0,
      assists        integer   NOT NULL DEFAULT 0,
      points         integer   NOT NULL DEFAULT 0,
      updated_at     text      NOT NULL DEFAULT ''
    )`,
  },
  {
    key:    "packs",
    prefix: "kickmint_packs",
    sql: `CREATE TABLE kickmint_packs (
      id             integer   PRIMARY KEY,
      wallet_address text      NOT NULL DEFAULT '',
      sticker_ids    text      NOT NULL DEFAULT '',
      tx_hash        text      NOT NULL DEFAULT '',
      opened_at      text      NOT NULL DEFAULT ''
    )`,
  },
  // ── Album Creator Marketplace Tables (7.2) ──────────────────────────────
  {
    key:    "albums",
    prefix: "kickmint_albums",
    sql: `CREATE TABLE kickmint_albums (
      id               integer  PRIMARY KEY,
      contract_address text     NOT NULL UNIQUE,
      creator_address  text     NOT NULL,
      name             text     NOT NULL DEFAULT '',
      pack_price       text     NOT NULL DEFAULT '0',
      stickers_per_pack integer NOT NULL DEFAULT 1,
      created_at       text     NOT NULL DEFAULT ''
    )`,
  },
  {
    key:    "listings",
    prefix: "kickmint_listings",
    sql: `CREATE TABLE kickmint_listings (
      id               integer  PRIMARY KEY,
      listing_id       integer  NOT NULL UNIQUE,
      seller_address   text     NOT NULL,
      album_contract   text     NOT NULL,
      token_id         integer  NOT NULL,
      price            text     NOT NULL DEFAULT '0',
      status           text     NOT NULL DEFAULT 'active',
      created_at       text     NOT NULL DEFAULT '',
      sold_at          text
    )`,
  },
];

// ── Create tables ────────────────────────────────────────────────────────────
const results = {};

for (const table of TABLES) {
  process.stdout.write(`📝  Creating ${table.prefix}... `);
  try {
    const { meta } = await db.prepare(table.sql).run();
    await meta.txn?.wait();
    const tableName = meta.txn?.name ?? `${table.prefix}_11155111_?`;
    results[table.key] = tableName;
    console.log(`✅  ${tableName}`);
  } catch (err) {
    console.error(`\n❌  Failed: ${err.message}`);
    process.exit(1);
  }
}

console.log();
console.log("━".repeat(60));
console.log("✅  All tables created on Sepolia!");
console.log("━".repeat(60));
console.log();
console.log("Table names:");
for (const [key, name] of Object.entries(results)) {
  console.log(`  ${key.padEnd(20)} → ${name}`);
}

// ── Write results to backend/.env ────────────────────────────────────────────
let envContent = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";

function upsertEnvVar(content, key, value) {
  const regex = new RegExp(`^${key}=.*$`, "m");
  const line  = `${key}=${value}`;
  return regex.test(content) ? content.replace(regex, line) : content + `\n${line}`;
}

for (const [key, name] of Object.entries(results)) {
  const envKey = `TABLELAND_${key.toUpperCase()}_TABLE`;
  envContent   = upsertEnvVar(envContent, envKey, name);
}

writeFileSync(envPath, envContent.trim() + "\n");
console.log();
console.log(`📄  Table names written to backend/.env`);
console.log();
