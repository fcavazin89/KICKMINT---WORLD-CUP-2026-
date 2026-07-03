"use client";

import { useAccount, useReadContracts } from "wagmi";
import { KICKMINT_CONTRACT_ADDRESS, KICKMINT_ABI } from "../config/web3";
import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import NFTCard from "./NFTCard";

const ALL_STICKER_IDS = Array.from({ length: 16 }, (_, i) => i + 1);
const IPFS_GATEWAY = "https://gateway.pinata.cloud/ipfs";

const STICKER_CIDS: Record<number, string> = {
  1: "QmRfWoMbSEJkHpRKk2z4Wr14pxBaxnn5KH6uZtoPBP9KUr",
  2: "QmRZyfb61DrN7fzrwmhngvUSRK9hYY5AARYRReSsjsESDW",
  3: "QmZ18a2GEW4R3Xwr3iMQ2eAip5Dbxo8rgVnRRbLf2QcjZB",
  4: "QmQGZ8HsAhCUzhCv42jGLHH6EouVdxJez7oHEtifnisHYF",
  5: "QmcQbmcviKzZDGupJ24u1diq771TW6q7XB6bSEFu9ta3g6",
  6: "QmQTgGioQtte1kho4K4ftjsPjy1B3HNTGfN4HQouwA23mq",
  7: "QmaX84WJjtgALKjvoCwNxEA5GPibU9ghw8e68Rze2RLK59",
  8: "QmSw8HphxiYjQ2b3qBQm5ckgZ2SRkxntoJYRFPsCTEgjGc",
  9: "QmVvtMkb3Az9CDRYmDFQGSEWMBgxLGEQaVaK6z5e39eC1r",
  10: "QmNQ4FUb3nRmusMT4DXi5R5DjwkomNqB4dVKYCDmgRfhxL",
  11: "QmQ9DJPuJhC1dk7pe2naaLasTqk9PoSsDFrWpJb65zg5Cx",
  12: "QmciquMtV5vrdb2vDRu6p4chiK14Ms1Fxfxj8hLsxaVXMn",
  13: "QmbiS6yZStEwxYpoDMDJdU7ixp1ZYooFhxrZ9GSCkzJmmc",
  14: "QmTyMppn45StXHMj3DwEVdNZDXADXi7WV5jNyWCiifict2",
  15: "QmRyxt9eEyALd5aJ9H3vAZrdrxrjDgzeXMBE8DRn9ZTFQ3",
  16: "QmUuxDNLKNUxVFFvs2ZvAd5ouH52V88cEPbxBYpYuQMgea",
};

interface StickerMetadata {
  name: string;
  description: string;
  image: string;
  attributes: { trait_type: string; value: string }[];
}

// Rarity config matching the mockup exactly
const RARITY_STYLE: Record<
  string,
  { border: string; label: string; glow: string; overlay: string }
> = {
  Lendária: {
    border: "border-holo-gold",
    label: "text-holo-gold",
    glow: "drop-shadow(0 0 8px rgba(245,158,11,0.5))",
    overlay: "border-holo-gold/30",
  },
  Épica: {
    border: "border-neon-purple/70",
    label: "text-neon-purple",
    glow: "drop-shadow(0 0 8px rgba(139,92,246,0.4))",
    overlay: "border-neon-purple/30",
  },
  Rara: {
    border: "border-blue-500",
    label: "text-blue-400",
    glow: "drop-shadow(0 0 8px rgba(59,130,246,0.4))",
    overlay: "border-blue-500/30",
  },
  Comum: {
    border: "border-slate-500/50",
    label: "text-slate-300",
    glow: "none",
    overlay: "border-primary/30",
  },
};

const RARITY_ORDER = ["Lendária", "Épica", "Rara", "Comum"];

export default function Album() {
  const { address, isConnected } = useAccount();
  const [metadados, setMetadados] = useState<Record<number, StickerMetadata>>({});
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  useEffect(() => {
    async function fetchAll() {
      const results: Record<number, StickerMetadata> = {};
      await Promise.all(
        ALL_STICKER_IDS.map(async (id) => {
          try {
            const res = await fetch(`${IPFS_GATEWAY}/${STICKER_CIDS[id]}`);
            results[id] = await res.json();
          } catch {
            results[id] = {
              name: `Figurinha #${String(id).padStart(3, "0")}`,
              description: "",
              image: "",
              attributes: [{ trait_type: "Raridade", value: "Comum" }],
            };
          }
        })
      );
      setMetadados(results);
    }
    fetchAll();
  }, []);

  const balanceContracts = ALL_STICKER_IDS.map((id) => ({
    address: KICKMINT_CONTRACT_ADDRESS,
    abi: KICKMINT_ABI,
    functionName: "balanceOf" as const,
    args: [address as `0x${string}`, BigInt(id)],
  }));

  const { data: balances } = useReadContracts({
    contracts: balanceContracts,
    query: { enabled: !!address },
  });

  const ownedCount = useMemo(() => {
    if (!balances) return 0;
    return balances.filter((b: any) => b.result && Number(b.result) > 0).length;
  }, [balances]);

  const progress = (ownedCount / ALL_STICKER_IDS.length) * 100;

  const getRarity = (id: number) =>
    metadados[id]?.attributes?.find((a) => a.trait_type === "Raridade")?.value || "Comum";
  const getOverall = (id: number) =>
    metadados[id]?.attributes?.find((a) => a.trait_type === "Overall")?.value || "";
  const getPosition = (id: number) =>
    metadados[id]?.attributes?.find((a) => a.trait_type === "Posição")?.value || "";

  const filteredIds = useMemo(() => {
    if (!activeFilter) return ALL_STICKER_IDS;
    return ALL_STICKER_IDS.filter((id) => getRarity(id) === activeFilter);
  }, [activeFilter, metadados]);

  const legendaryOwned = ALL_STICKER_IDS.filter(
    (id) =>
      getRarity(id) === "Lendária" &&
      balances?.[id - 1]?.result &&
      Number(balances[id - 1].result) > 0
  ).length;
  const legendaryTotal = ALL_STICKER_IDS.filter((id) => getRarity(id) === "Lendária").length;
  const rareOwned = ALL_STICKER_IDS.filter(
    (id) =>
      getRarity(id) === "Rara" &&
      balances?.[id - 1]?.result &&
      Number(balances[id - 1].result) > 0
  ).length;
  const rareTotal = ALL_STICKER_IDS.filter((id) => getRarity(id) === "Rara").length;

  if (!isConnected) {
    return (
      <div className="text-center py-16 text-on-surface-variant">
        <span
          className="material-symbols-outlined text-[80px] text-primary/30 block mb-4"
          style={{ fontVariationSettings: "'FILL' 1" }}
        >
          auto_stories
        </span>
        <p className="text-lg font-display font-bold">Conecte sua carteira</p>
        <p className="text-sm mt-1">Para ver seu álbum de figurinhas</p>
      </div>
    );
  }

  return (
    <div>
      {/* ── Minha Coleção ── */}
      <section className="mt-4 mb-6 glass p-6 rounded-xl animate-fade-in-up">
        <div className="flex justify-between items-end mb-4">
          <div>
            <h2 className="font-display font-bold text-xl text-on-surface">Minha Coleção</h2>
            <p className="text-sm text-on-surface-variant">Temporada 2024 • Série A</p>
          </div>
          <div className="text-right">
            <span className="font-display font-bold text-2xl text-primary">{ownedCount}</span>
            <span className="font-display font-bold text-2xl text-on-surface-variant">
              /{ALL_STICKER_IDS.length}
            </span>
          </div>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-surface-variant h-3 rounded-full overflow-hidden">
          <motion.div
            className="bg-gradient-to-r from-primary to-teal-400 h-full shadow-[0_0_12px_rgba(78,222,163,0.4)]"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 1, ease: "easeOut" }}
          />
        </div>

        {/* Stats */}
        <div className="flex gap-4 mt-6">
          <div className="flex-1 bg-surface-container p-3 rounded-lg border border-outline-variant flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary-container/20 flex items-center justify-center text-primary">
              <span className="material-symbols-outlined">star</span>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-on-surface-variant tracking-wider">
                Lendárias
              </p>
              <p className="font-mono font-bold text-on-surface">
                {String(legendaryOwned).padStart(2, "0")}/{legendaryTotal}
              </p>
            </div>
          </div>
          <div className="flex-1 bg-surface-container p-3 rounded-lg border border-outline-variant flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-neon-purple/20 flex items-center justify-center text-neon-purple">
              <span className="material-symbols-outlined">auto_awesome</span>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-on-surface-variant tracking-wider">
                Raras
              </p>
              <p className="font-mono font-bold text-on-surface">
                {String(rareOwned).padStart(2, "0")}/{rareTotal}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Filter chips ── */}
      <div className="flex gap-2 mb-5 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveFilter(null)}
          className={`px-3 py-1.5 rounded-full text-xs font-mono font-bold uppercase tracking-wider transition-all whitespace-nowrap border ${
            !activeFilter
              ? "bg-primary/20 text-primary border-primary/40"
              : "bg-surface-container text-on-surface-variant border-outline-variant hover:border-primary"
          }`}
        >
          Todas
        </button>
        {RARITY_ORDER.map((r) => (
          <button
            key={r}
            onClick={() => setActiveFilter(r)}
            className={`px-3 py-1.5 rounded-full text-xs font-mono font-bold uppercase tracking-wider transition-all whitespace-nowrap border ${
              activeFilter === r
                ? "bg-primary/20 text-primary border-primary/40"
                : "bg-surface-container text-on-surface-variant border-outline-variant hover:border-primary"
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* ── Card grid ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 pb-8">
        {filteredIds.map((id, index) => {
          const balance = balances?.[id - 1]?.result ? Number(balances[id - 1].result) : 0;
          const owned = balance > 0;
          const rarity = getRarity(id);
          const style = RARITY_STYLE[rarity] || RARITY_STYLE.Comum;
          const overall = getOverall(id);
          const meta = metadados[id];
          const imageUrl = meta?.image
            ? meta.image.startsWith("ipfs://")
              ? `${IPFS_GATEWAY}/${meta.image.replace("ipfs://", "")}`
              : meta.image
            : null;

          if (!owned) {
            return (
              <motion.div
                key={id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
                className="nft-card-aspect rounded-xl border-2 border-dashed border-outline-variant bg-surface-container-low flex flex-col items-center justify-center group hover:border-primary transition-colors cursor-pointer"
              >
                <div className="w-20 h-20 bg-surface-variant/40 rounded-full flex items-center justify-center grayscale opacity-60 group-hover:opacity-80 transition-opacity">
                  <span className="material-symbols-outlined text-5xl text-outline">
                    person
                  </span>
                </div>
                <p className="mt-4 font-mono text-on-surface-variant text-[10px] uppercase tracking-widest group-hover:text-primary">
                  Slot #{String(id).padStart(3, "0")}
                </p>
              </motion.div>
            );
          }

          return (
            <motion.div
              key={id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
            >
              <NFTCard
                id={id}
                name={meta?.name || `Figurinha #${id}`}
                rarity={rarity as any}
                overall={typeof getOverall(id) === "string" ? parseInt(getOverall(id)) || 75 : 75}
                position={getPosition(id)}
                imageUrl={imageUrl}
                balance={balance}
                size="sm"
              />
            </motion.div>
          );
        })}
      </div>

      {/* FAB — Add sticker */}
      <div className="fixed bottom-24 right-6 z-40">
        <button className="w-14 h-14 bg-gradient-to-br from-primary to-primary-container text-on-primary-container rounded-full shadow-lg shadow-primary/20 flex items-center justify-center active:scale-95 transition-transform group">
          <span className="material-symbols-outlined text-3xl group-hover:rotate-12 transition-transform">
            add_box
          </span>
        </button>
      </div>
    </div>
  );
}
