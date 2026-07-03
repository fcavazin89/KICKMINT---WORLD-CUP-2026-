"use client";

import { motion } from "framer-motion";

const tabs = [
  { id: "album",   label: "Álbum",   icon: "menu_book" },
  { id: "pacotes", label: "Pacotes", icon: "category" },
  { id: "mercado", label: "Mercado", icon: "storefront" },
  { id: "perfil",  label: "Perfil",  icon: "person" },
] as const;

type TabId = (typeof tabs)[number]["id"];

interface BadgeMap {
  album?: number;
  pacotes?: number;
  mercado?: number;
  perfil?: number;
}

interface BottomNavProps {
  active: string;
  onSelect: (id: string) => void;
  badges?: BadgeMap;
}

export default function BottomNav({ active, onSelect, badges = {} }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 left-0 w-full flex justify-around items-center px-4 py-2 pb-safe bg-surface-container/95 backdrop-blur-xl border-t border-outline-variant shadow-[0_-4px_16px_rgba(0,0,0,0.6)] z-50 rounded-t-2xl">
      {tabs.map((tab) => {
        const isActive = active === tab.id;
        const badge = badges[tab.id as keyof BadgeMap];

        return (
          <button
            key={tab.id}
            onClick={() => onSelect(tab.id)}
            className={`relative flex flex-col items-center justify-center gap-0.5 px-3 py-2 rounded-xl transition-all duration-200 active:scale-90 ${
              isActive
                ? "text-primary"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {/* Active pill indicator */}
            {isActive && (
              <motion.div
                layoutId="nav-active-pill"
                className="absolute inset-0 bg-primary/15 rounded-xl"
                transition={{ type: "spring", stiffness: 500, damping: 35 }}
              />
            )}

            {/* Icon */}
            <span
              className="material-symbols-outlined text-[24px] relative z-10"
              style={
                isActive
                  ? { fontVariationSettings: "'FILL' 1" }
                  : { fontVariationSettings: "'FILL' 0" }
              }
            >
              {tab.icon}
            </span>

            {/* Label */}
            <span
              className={`text-[10px] font-mono font-bold uppercase tracking-wider relative z-10 ${
                isActive ? "text-primary" : "text-on-surface-variant"
              }`}
            >
              {tab.label}
            </span>

            {/* Badge dot */}
            {badge && badge > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-primary text-black text-[9px] font-bold rounded-full flex items-center justify-center z-20">
                {badge > 9 ? "9+" : badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
