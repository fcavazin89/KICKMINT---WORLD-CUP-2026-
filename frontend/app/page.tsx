"use client";

import Navbar from "../components/Navbar";
import PackOpener from "../components/PackOpener";
import MercadoTab from "../components/MercadoTab";
import Album from "../components/Album";
import Ranking from "../components/Ranking";
import BottomNav from "../components/BottomNav";
import AnimatedBackground from "../components/AnimatedBackground";
import Web3Status from "../components/Web3Status";
import { useAccount } from "wagmi";
import { useState, useMemo } from "react";
import { motion } from "framer-motion";

type TabId = "album" | "pacotes" | "mercado" | "ranking" | "perfil";

export default function Home() {
  const { isConnected } = useAccount();
  const [activeTab, setActiveTab] = useState<TabId>("album");

  const badges = useMemo(() => {
    const map: Record<string, number> = {};
    return map;
  }, []);

  const pageVariants = {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -10 },
  };

  return (
    <main className="min-h-screen bg-surface relative">
      {/* Animated shader background */}
      <AnimatedBackground />

      {/* Content layer */}
      <div className="relative z-10">
        <Navbar />

        <div className="pt-20 pb-28 px-4 max-w-6xl mx-auto">

          {/* ── ÁLBUM ── */}
          {activeTab === "album" && (
            <motion.div
              key="album"
              variants={pageVariants}
              initial="initial"
              animate="animate"
              transition={{ duration: 0.2 }}
            >
              <Album />
              {!isConnected && (
                <div className="mt-8 text-center">
                  <div className="inline-block glass rounded-2xl p-6 max-w-md">
                    <h3 className="text-lg font-display font-bold mb-3">Como funciona</h3>
                    <ol className="text-left text-on-surface-variant space-y-2 text-sm">
                      <li className="flex items-start gap-2">
                        <span className="text-primary font-bold">1.</span>
                        Conecte sua carteira (MetaMask / WalletConnect)
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary font-bold">2.</span>
                        Compre pacotes com ETH da Sepolia Testnet
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary font-bold">3.</span>
                        Cada pacote revela 3 figurinhas aleatórias
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary font-bold">4.</span>
                        Complete o álbum e ganhe pontos de fantasy
                      </li>
                    </ol>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* ── PACOTES ── fullscreen like mockup */}
          {activeTab === "pacotes" && (
            <PackOpener />
          )}

          {/* ── MERCADO ── */}
          {activeTab === "mercado" && (
            <motion.div
              key="mercado"
              variants={pageVariants}
              initial="initial"
              animate="animate"
              transition={{ duration: 0.2 }}
              className="flex flex-col items-center"
            >
              <MercadoTab onBuyPack={() => setActiveTab("pacotes")} />
            </motion.div>
          )}

          {/* ── RANKING ── */}
          {activeTab === "ranking" && (
            <motion.div
              key="ranking"
              variants={pageVariants}
              initial="initial"
              animate="animate"
              transition={{ duration: 0.2 }}
              className="flex flex-col items-center pt-4"
            >
              <div className="text-center mb-8">
                <h1 className="text-3xl md:text-4xl font-display font-extrabold mb-2 text-gradient-gold">
                  Ranking
                </h1>
                <p className="text-on-surface-variant text-sm">Os melhores do KickMint</p>
              </div>
              <div className="w-full max-w-2xl">
                <Ranking />
              </div>
            </motion.div>
          )}

          {/* ── PERFIL ── */}
          {activeTab === "perfil" && (
            <motion.div
              key="perfil"
              variants={pageVariants}
              initial="initial"
              animate="animate"
              transition={{ duration: 0.2 }}
              className="flex flex-col items-center pt-4"
            >
              <div className="text-center mb-8">
                <h1 className="text-3xl md:text-4xl font-display font-extrabold mb-2 text-gradient">
                  Perfil
                </h1>
              </div>
              <Web3Status />
            </motion.div>
          )}
        </div>

        <BottomNav active={activeTab as any} onSelect={setActiveTab} badges={badges} />
      </div>
    </main>
  );
}
