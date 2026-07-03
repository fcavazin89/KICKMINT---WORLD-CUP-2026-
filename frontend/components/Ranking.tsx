"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

interface PlayerScore {
  id: number;
  name: string;
  position: string;
  points: number;
  goals: number;
  assists: number;
}

interface Collector {
  wallet_address: string;
  total_points: number;
  pack_count: number;
  sticker_count: number;
}

const POSITION_LABELS: Record<string, string> = {
  GOL: "Goleiro",
  ZAG: "Zagueiro",
  LAT: "Lateral",
  VOL: "Volante",
  MEI: "Meia",
  ATA: "Atacante",
};

const RANKING_ICONS = ["🥇", "🥈", "🥉"];
const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:9000";

const TAB_OPTIONS = [
  { id: "players",    label: "Jogadores" },
  { id: "collectors", label: "Colecionadores" },
] as const;

type TabId = (typeof TAB_OPTIONS)[number]["id"];

export default function Ranking() {
  const [players,    setPlayers]    = useState<PlayerScore[]>([]);
  const [collectors, setCollectors] = useState<Collector[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [activeTab,  setActiveTab]  = useState<TabId>("players");

  useEffect(() => {
    async function fetchLeaderboard() {
      try {
        const res  = await fetch(`${BACKEND}/api/leaderboard`);
        const data = await res.json();
        setPlayers(Array.isArray(data) ? data : []);
      } catch {
        setPlayers([]);
      } finally {
        setLoading(false);
      }
    }
    fetchLeaderboard();
  }, []);

  useEffect(() => {
    if (activeTab !== "collectors") return;
    async function fetchCollectors() {
      try {
        const res  = await fetch(`${BACKEND}/api/leaderboard/wallets`);
        const data = await res.json();
        setCollectors(Array.isArray(data) ? data : []);
      } catch {
        setCollectors([]);
      }
    }
    fetchCollectors();
  }, [activeTab]);

  return (
    <div className="w-full">
      {/* Tab pills */}
      <div className="flex gap-2 mb-6 overflow-x-auto no-scrollbar">
        {TAB_OPTIONS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-1.5 rounded-full text-xs font-mono font-bold uppercase tracking-wider transition-all whitespace-nowrap ${
              activeTab === tab.id
                ? "bg-primary/20 text-primary border border-primary/30"
                : "bg-surface-container text-on-surface-variant border border-transparent hover:border-outline"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Jogadores ── */}
      {activeTab === "players" && (
        <div className="space-y-2">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <motion.div
                className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full"
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
              />
            </div>
          ) : players.length === 0 ? (
            <div className="glass rounded-xl p-8 text-center">
              <span className="text-4xl mb-3 block">🏆</span>
              <h3 className="font-display font-bold text-lg mb-2">
                Nenhum dado ainda
              </h3>
              <p className="text-sm text-on-surface-variant">
                Backend rodando em modo simulação — pontos serão atualizados a cada 30 min
              </p>
            </div>
          ) : (
            players.map((player, index) => {
              const isTop3 = index < 3;
              return (
                <motion.div
                  key={player.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.03 }}
                  className={`glass rounded-xl px-4 py-3 flex items-center gap-4 ${
                    isTop3 ? "border border-holo-gold/20" : ""
                  }`}
                >
                  <div className="w-8 text-center flex-shrink-0">
                    {isTop3 ? (
                      <span className="text-lg">{RANKING_ICONS[index]}</span>
                    ) : (
                      <span className="text-sm font-mono font-bold text-on-surface-variant">
                        #{index + 1}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="font-display font-bold text-sm truncate text-on-surface">
                        {player.name}
                      </h4>
                      <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant">
                        {POSITION_LABELS[player.position] || player.position}
                      </span>
                    </div>
                    <div className="flex gap-3 mt-0.5 text-[10px] font-mono text-on-surface-variant">
                      <span>{player.goals} gols</span>
                      <span>{player.assists} assist.</span>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <div className={`text-lg font-display font-bold ${isTop3 ? "text-holo-gold" : "text-primary"}`}>
                      {player.points}
                    </div>
                    <div className="text-[9px] font-mono text-on-surface-variant uppercase tracking-wider">pts</div>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      )}

      {/* ── Colecionadores ── */}
      {activeTab === "collectors" && (
        <div className="space-y-2">
          {collectors.length === 0 ? (
            <div className="glass rounded-xl p-8 text-center">
              <span className="text-4xl mb-3 block">👥</span>
              <h3 className="font-display font-bold text-lg mb-2">Sem dados ainda</h3>
              <p className="text-sm text-on-surface-variant">
                Abra pacotes para aparecer aqui
              </p>
            </div>
          ) : (
            collectors.map((c, i) => (
              <motion.div
                key={c.wallet_address}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.03 }}
                className={`glass rounded-xl px-4 py-3 flex items-center gap-4 ${i < 3 ? "border border-holo-gold/20" : ""}`}
              >
                <div className="w-8 text-center flex-shrink-0">
                  {i < 3 ? (
                    <span className="text-lg">{RANKING_ICONS[i]}</span>
                  ) : (
                    <span className="text-sm font-mono font-bold text-on-surface-variant">#{i + 1}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-mono text-xs text-primary truncate">
                    {c.wallet_address.slice(0, 8)}...{c.wallet_address.slice(-6)}
                  </p>
                  <p className="text-[10px] font-mono text-on-surface-variant mt-0.5">
                    {c.pack_count} packs • {c.sticker_count} figurinhas
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className={`text-lg font-display font-bold ${i < 3 ? "text-holo-gold" : "text-primary"}`}>
                    {c.total_points}
                  </div>
                  <div className="text-[9px] font-mono text-on-surface-variant uppercase tracking-wider">pts</div>
                </div>
              </motion.div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
