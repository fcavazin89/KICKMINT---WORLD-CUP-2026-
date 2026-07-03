"use client";

import Image from "next/image";
import { motion } from "framer-motion";

interface PackStoreProps {
  onBuyPack: () => void;
}

export default function PackStore({ onBuyPack }: PackStoreProps) {
  return (
    <div className="w-full max-w-2xl mx-auto space-y-6">

      {/* ── Featured: Pacote Elite ── */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative group"
      >
        <div className="absolute -inset-1 bg-gradient-to-r from-primary to-holo-gold rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-1000" />
        <div className="relative glass rounded-2xl overflow-hidden shadow-2xl border border-primary/20">

          {/* Pack image */}
          <div className="aspect-[4/5] relative overflow-hidden">
            <Image
              src="/pack-elite.png"
              alt="Pacote Elite KickMint"
              fill
              className="object-cover transition-transform duration-700 group-hover:scale-110"
              sizes="(max-width: 768px) 100vw, 640px"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent" />

            {/* Elite badge */}
            <div className="absolute top-4 right-4 bg-holo-gold text-on-primary-fixed font-mono text-xs font-bold px-3 py-1 rounded-full shadow-lg flex items-center gap-1">
              <span
                className="material-symbols-outlined text-[14px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                star
              </span>
              ELITE NFT
            </div>
          </div>

          {/* Pack info */}
          <div className="p-6 space-y-4">
            <div className="flex justify-between items-end">
              <div>
                <h3 className="font-display font-extrabold text-xl text-primary uppercase tracking-tight">
                  PACOTE ELITE
                </h3>
                <p className="text-on-surface-variant text-sm">5 Figurinhas • 1 Garantida Rara+</p>
              </div>
              <div className="text-right">
                <span className="block text-holo-gold font-mono font-bold text-xl">0.05 ETH</span>
                <span className="text-on-surface-variant text-xs">≈ $124.50</span>
              </div>
            </div>
            <button
              onClick={onBuyPack}
              className="w-full py-4 bg-gradient-to-r from-primary-container to-[#065f46] text-on-primary-container font-display font-bold text-base rounded-xl shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_30px_rgba(16,185,129,0.5)] active:scale-[0.98] transition-all flex items-center justify-center gap-3"
            >
              <span className="material-symbols-outlined">shopping_cart</span>
              Comprar e Abrir
            </button>
          </div>
        </div>
      </motion.section>

      {/* ── Mais opções ── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h4 className="font-display font-bold text-on-surface">Mais Opções</h4>
          <span className="font-mono text-xs text-primary cursor-pointer hover:underline">
            Ver todos
          </span>
        </div>
        <div className="space-y-3">
          {/* Pacote Raro */}
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            onClick={onBuyPack}
            className="glass p-4 rounded-xl flex items-center gap-4 border-l-4 border-neon-purple cursor-pointer hover:bg-surface-variant/30 transition-colors group"
          >
            <div className="w-20 h-20 rounded-lg overflow-hidden bg-surface-container-highest flex-shrink-0 flex items-center justify-center">
              <span className="material-symbols-outlined text-4xl text-neon-purple/60">
                auto_awesome
              </span>
            </div>
            <div className="flex-grow min-w-0">
              <h5 className="font-display font-bold text-base text-on-surface">Pacote Raro</h5>
              <p className="text-on-surface-variant text-sm">3 Figurinhas • Sorte Épica</p>
            </div>
            <div className="text-right flex-shrink-0">
              <span className="font-mono font-bold text-neon-purple">0.02 ETH</span>
              <button className="mt-1 block text-primary font-mono bg-primary/10 px-2 py-1 rounded text-[10px] uppercase tracking-wide w-full">
                DETALHES
              </button>
            </div>
          </motion.div>

          {/* Pacote Comum */}
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            onClick={onBuyPack}
            className="glass p-4 rounded-xl flex items-center gap-4 border-l-4 border-outline cursor-pointer hover:bg-surface-variant/30 transition-colors group"
          >
            <div className="w-20 h-20 rounded-lg overflow-hidden bg-surface-container-highest flex-shrink-0 flex items-center justify-center">
              <span className="material-symbols-outlined text-4xl text-outline/60">widgets</span>
            </div>
            <div className="flex-grow min-w-0">
              <h5 className="font-display font-bold text-base text-on-surface">Pacote Comum</h5>
              <p className="text-on-surface-variant text-sm">3 Figurinhas • Base Set</p>
            </div>
            <div className="text-right flex-shrink-0">
              <span className="font-mono font-bold text-on-surface-variant">0.005 ETH</span>
              <button className="mt-1 block text-primary font-mono bg-primary/10 px-2 py-1 rounded text-[10px] uppercase tracking-wide w-full">
                DETALHES
              </button>
            </div>
          </motion.div>
        </div>
      </div>

      {/* ── Promo banner ── */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="glass p-6 rounded-2xl relative overflow-hidden"
      >
        <div className="shimmer absolute inset-0 pointer-events-none opacity-30" />
        <div className="relative z-10">
          <h4 className="font-display font-bold text-xl text-primary mb-2">
            Início de Temporada!
          </h4>
          <p className="text-on-surface-variant text-sm mb-4">
            Ganhe um Pacote Comum grátis ao completar seu primeiro desafio de troca.
          </p>
          <button className="px-6 py-2 border border-primary text-primary rounded-full font-mono text-xs font-bold hover:bg-primary/10 transition-all uppercase tracking-wider">
            Saber Mais
          </button>
        </div>
      </motion.section>

      {/* Probabilities */}
      <div className="glass rounded-xl p-4">
        <p className="text-on-surface-variant text-xs font-mono uppercase tracking-wider mb-3 flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px]">info</span>
          Probabilidades
        </p>
        <div className="flex gap-4 flex-wrap">
          {[
            { label: "Comum", pct: "70%", color: "bg-zinc-500" },
            { label: "Rara", pct: "20%", color: "bg-blue-500" },
            { label: "Épica", pct: "8%", color: "bg-neon-purple" },
            { label: "Lendária", pct: "2%", color: "bg-holo-gold" },
          ].map((r) => (
            <div key={r.label} className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${r.color}`} />
              <span className="text-xs font-mono text-on-surface-variant">
                {r.label} <span className="text-on-surface font-bold">{r.pct}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
