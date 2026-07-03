"use client";

import Image from "next/image";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, useBalance } from "wagmi";
import { formatEther } from "viem";

export default function Navbar() {
  const { address, isConnected } = useAccount();
  const { data: balance } = useBalance({ address });

  return (
    <header className="fixed top-0 w-full z-50 bg-background/80 backdrop-blur-md border-b border-outline-variant shadow-sm flex justify-between items-center px-4 h-16">
      {/* Logo */}
      <div className="flex items-center gap-2 cursor-pointer active:scale-95 transition-transform">
        <Image
          src="/logo.png"
          alt="KickMint Logo"
          width={32}
          height={32}
          className="rounded-lg object-contain"
          priority
        />
        <span className="font-display text-xl font-black text-primary italic tracking-tighter">
          KickMint
        </span>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-2">
        {isConnected && balance ? (
          <div className="flex items-center gap-2 bg-surface-container px-3 py-1.5 rounded-full border border-outline-variant cursor-pointer hover:border-primary transition-colors active:scale-95">
            <span
              className="material-symbols-outlined text-holo-gold text-[20px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              payments
            </span>
            <span className="font-mono font-bold text-sm text-primary">
              {parseFloat(formatEther(balance.value)).toFixed(2)} ETH
            </span>
          </div>
        ) : (
          <ConnectButton
            accountStatus="address"
            chainStatus="icon"
            showBalance={false}
          />
        )}
        {isConnected && (
          <ConnectButton
            accountStatus="address"
            chainStatus="icon"
            showBalance={false}
          />
        )}
      </div>
    </header>
  );
}
