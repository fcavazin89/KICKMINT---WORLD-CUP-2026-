"use client";

import { useState } from "react";
import PackStore from "./PackStore";
import P2PMarketplace from "./P2PMarketplace";

type SubTab = "pacotes" | "p2p";

interface Props {
  onBuyPack: () => void;
}

export default function MercadoTab({ onBuyPack }: Props) {
  const [subTab, setSubTab] = useState<SubTab>("pacotes");

  return (
    <div className="flex flex-col items-center">
      <div className="text-center mb-6">
        <h1 className="text-3xl md:text-4xl font-display font-extrabold mb-2 text-gradient-gold">
          Mercado
        </h1>
        <p className="text-on-surface-variant text-sm">
          {subTab === "pacotes"
            ? "Pacotes premium com raridades garantidas"
            : "Compre e venda figurinhas individualmente"}
        </p>
      </div>

      {/* Sub-aba bar */}
      <div className="flex gap-2 mb-6 bg-surface border border-outline rounded-xl p-1">
        <button
          onClick={() => setSubTab("pacotes")}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
            subTab === "pacotes"
              ? "bg-primary text-white"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          Pacotes
        </button>
        <button
          onClick={() => setSubTab("p2p")}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
            subTab === "p2p"
              ? "bg-primary text-white"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          Figurinhas P2P
        </button>
      </div>

      {subTab === "pacotes" ? (
        <div className="w-full max-w-2xl">
          <PackStore onBuyPack={onBuyPack} />
        </div>
      ) : (
        <div className="w-full max-w-4xl">
          <P2PMarketplace />
        </div>
      )}
    </div>
  );
}
