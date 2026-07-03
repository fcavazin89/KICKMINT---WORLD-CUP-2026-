"use client";

import { motion } from "framer-motion";

interface NFTCardProps {
  id: number;
  name: string;
  rarity: "Comum" | "Rara" | "Épica" | "Lendária";
  overall: number;
  position?: string;
  imageUrl?: string | null;
  balance?: number;
  size?: "sm" | "md" | "lg";
  /** fan position: -1=left, 0=center, 1=right */
  fanIndex?: number;
  fanTotal?: number;
  revealed?: boolean;
  onClick?: () => void;
}

// Derived stats from overall (deterministic formula used in reveal)
function deriveStats(overall: number, rarity: string) {
  const base = overall;
  return {
    AVG: Math.round(base * 0.28),
    RVS: Math.round(base * 0.94),
    AGS: Math.round(base * 0.22),
    AND: Math.round(base * 0.91),
    DEC: base,
  };
}

const RARITY_CONFIG = {
  Lendária: {
    border: "border-holo-gold",
    headerBg: "bg-[#1a1200]",
    headerText: "text-holo-gold",
    headerBorder: "border-holo-gold/60",
    glow: "shadow-[0_0_40px_rgba(245,158,11,0.45)]",
    statColor: "text-white",
    badgeClass: "text-holo-gold border-holo-gold/50",
    gradient: "from-[#1a1200] via-[#0e1511] to-[#0e1511]",
    badgeText: "LEGENDARY RARE",
  },
  Épica: {
    border: "border-neon-purple",
    headerBg: "bg-[#120a1a]",
    headerText: "text-neon-purple",
    headerBorder: "border-neon-purple/60",
    glow: "shadow-[0_0_30px_rgba(139,92,246,0.4)]",
    statColor: "text-white",
    badgeClass: "text-neon-purple border-neon-purple/50",
    gradient: "from-[#120a1a] via-[#0e1511] to-[#0e1511]",
    badgeText: "EPIC RARE",
  },
  Rara: {
    border: "border-blue-500",
    headerBg: "bg-[#00091a]",
    headerText: "text-blue-400",
    headerBorder: "border-blue-500/60",
    glow: "shadow-[0_0_25px_rgba(59,130,246,0.35)]",
    statColor: "text-white",
    badgeClass: "text-blue-400 border-blue-500/50",
    gradient: "from-[#00091a] via-[#0e1511] to-[#0e1511]",
    badgeText: "RARE",
  },
  Comum: {
    border: "border-slate-600/60",
    headerBg: "bg-[#111]",
    headerText: "text-slate-400",
    headerBorder: "border-slate-600/40",
    glow: "",
    statColor: "text-white",
    badgeClass: "text-slate-400 border-slate-600/50",
    gradient: "from-[#111] via-[#0e1511] to-[#0e1511]",
    badgeText: "COMMON",
  },
};

export default function NFTCard({
  id,
  name,
  rarity,
  overall,
  position,
  imageUrl,
  balance,
  size = "md",
  fanIndex,
  fanTotal,
  revealed = true,
  onClick,
}: NFTCardProps) {
  const cfg = RARITY_CONFIG[rarity] || RARITY_CONFIG.Comum;
  const stats = deriveStats(overall, rarity);

  const sizeMap = {
    sm: "w-32",
    md: "w-44",
    lg: "w-64",
  };

  // Fan layout transform
  let fanStyle: React.CSSProperties = {};
  if (fanIndex !== undefined && fanTotal !== undefined && fanTotal > 1) {
    const center = (fanTotal - 1) / 2;
    const offset = (fanIndex - center) * 80;
    const rotate = (fanIndex - center) * 9;
    const isCenter = fanIndex === Math.floor(fanTotal / 2);
    fanStyle = {
      transform: `translateX(${offset}px) rotate(${rotate}deg) scale(${isCenter ? 1.05 : 0.88})`,
      zIndex: isCenter ? 30 : fanTotal - Math.abs(fanIndex - Math.floor(fanTotal / 2)),
    };
  }

  return (
    <motion.div
      className={`relative ${sizeMap[size]} aspect-[3/4] rounded-2xl overflow-hidden border-2 ${cfg.border} ${cfg.glow} cursor-pointer select-none`}
      style={fanStyle}
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
    >
      {/* Header badge */}
      <div
        className={`absolute top-0 inset-x-0 z-20 flex items-center justify-center py-1 ${cfg.headerBg} border-b ${cfg.headerBorder}`}
      >
        <span className={`text-[9px] font-mono font-bold uppercase tracking-[0.15em] ${cfg.headerText}`}>
          {cfg.badgeText}
        </span>
      </div>

      {/* 8k badge top-right */}
      <div className="absolute top-1 right-1.5 z-30 w-7 h-7 rounded-full bg-black/80 border border-white/20 flex items-center justify-center">
        <span className="text-[8px] font-mono font-bold text-white">8k</span>
      </div>

      {/* Player image */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/80">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={name}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className={`w-full h-full bg-gradient-to-br ${cfg.gradient} flex items-center justify-center`}>
            <span className="material-symbols-outlined text-[80px] text-white/20">
              sports_soccer
            </span>
          </div>
        )}
      </div>

      {/* Holographic border shine overlay */}
      {rarity !== "Comum" && (
        <div
          className="absolute inset-0 pointer-events-none rounded-2xl"
          style={{
            background:
              "linear-gradient(135deg, rgba(255,255,255,0.08) 0%, transparent 40%, transparent 60%, rgba(255,255,255,0.06) 100%)",
          }}
        />
      )}

      {/* Quantity badge */}
      {balance && balance > 1 && (
        <div className="absolute top-7 left-2 z-30 bg-holo-gold text-black text-[10px] font-mono font-bold px-1.5 py-0.5 rounded">
          x{balance}
        </div>
      )}

      {/* Mid rarity label */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-20 px-3 py-0.5 rounded-full border ${cfg.badgeClass} bg-black/70 backdrop-blur-sm`}
        style={{ bottom: "52px" }}
      >
        <span className="text-[9px] font-mono font-bold uppercase tracking-wider">
          {rarity === "Lendária" ? "LEGENDARY RARE" : rarity === "Épica" ? "EPIC RARE" : rarity === "Rara" ? "RARE" : "COMMON"}
        </span>
      </div>

      {/* Stats bar */}
      <div className="absolute bottom-0 inset-x-0 z-20 bg-[#0d1210]/95 backdrop-blur-sm pt-1 pb-1.5 px-2">
        <div className="flex items-end justify-between">
          {Object.entries(stats).map(([key, val]) => (
            <div key={key} className="flex flex-col items-center gap-0">
              <span className={`font-mono font-bold leading-none ${size === "lg" ? "text-2xl" : "text-base"} ${cfg.statColor}`}>
                {val}
              </span>
              <span className="text-[7px] font-mono text-on-surface-variant uppercase tracking-wider">
                {key}
              </span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
