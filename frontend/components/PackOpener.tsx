"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import {
  useWriteContract,
  useWaitForTransactionReceipt,
  useReadContract,
} from "wagmi";
import { KICKMINT_CONTRACT_ADDRESS, KICKMINT_ABI } from "../config/web3";
import { motion, AnimatePresence } from "framer-motion";
import { formatEther, decodeEventLog } from "viem";
import { useAccount } from "wagmi";
import NFTCard from "./NFTCard";

// ── Token metadata ────────────────────────────────────────────────────────────
const TOKEN_RARITY: Record<number, "Comum" | "Rara" | "Épica" | "Lendária"> = {
  1: "Comum", 2: "Comum", 3: "Comum", 4: "Comum",
  5: "Comum", 6: "Comum", 7: "Comum", 8: "Comum",
  9: "Rara", 10: "Rara", 11: "Rara", 12: "Rara",
  13: "Épica", 14: "Épica", 15: "Épica",
  16: "Lendária",
};

const TOKEN_NAME: Record<number, string> = {
  1: "Atacante Relâmpago", 2: "Meia Armador", 3: "Zagueiro Firme", 4: "Goleiro Defensor",
  5: "Lateral Veloz", 6: "Volante Marcador", 7: "Ponta Ágil", 8: "Centroavante",
  9: "Craque Meia", 10: "Artilheiro", 11: "Defensor Sólido", 12: "Goleiro Muralha",
  13: "Lenda Meia", 14: "Fenômeno", 15: "Muro Defensivo", 16: "GOAT - O Escolhido",
};

const TOKEN_OVERALL: Record<number, number> = {
  1: 75, 2: 73, 3: 72, 4: 74, 5: 71, 6: 73, 7: 74, 8: 76,
  9: 82, 10: 84, 11: 83, 12: 85, 13: 90, 14: 91, 15: 89, 16: 99,
};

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

function getImageUrl(id: number) {
  return `${IPFS_GATEWAY}/${STICKER_CIDS[id]}`;
}

function spawnConfetti(container: HTMLElement) {
  const colors = ["#4edea3", "#F59E0B", "#8B5CF6", "#00ff94", "#F8FAFC"];
  for (let i = 0; i < 100; i++) {
    const el = document.createElement("div");
    el.style.cssText = `
      position:absolute;width:7px;height:7px;
      background:${colors[Math.floor(Math.random() * colors.length)]};
      border-radius:2px;pointer-events:none;
      left:${Math.random() * 100}vw;top:-10px;
      transform:rotate(${Math.random() * 360}deg);
    `;
    container.appendChild(el);
    let top = -10, left = parseFloat(el.style.left);
    const spd = 2.5 + Math.random() * 4;
    const drift = (Math.random() - 0.5) * 8;
    const id2 = setInterval(() => {
      top += spd; left += drift / 10;
      el.style.top = top + "px"; el.style.left = left + "vw";
      if (top > window.innerHeight) { clearInterval(id2); el.remove(); }
    }, 16);
  }
}

// ── PackOpened event ABI for decoding ────────────────────────────────────────
const PACK_OPENED_ABI = [{
  name: "PackOpened",
  type: "event",
  inputs: [
    { name: "buyer", type: "address", indexed: true },
    { name: "stickerIds", type: "uint256[]", indexed: false },
  ],
}] as const;

type Phase = "store" | "purchasing" | "reveal";

export default function PackOpener() {
  const { address } = useAccount();
  const [phase, setPhase] = useState<Phase>("store");
  const [txStatus, setTxStatus] = useState<"idle" | "wallet" | "confirming" | "done">("idle");
  const [openedIds, setOpenedIds] = useState<number[]>([]);
  const [revealedCount, setRevealedCount] = useState(0);
  const [txError, setTxError] = useState<string | null>(null);
  const confettiRef = useRef<HTMLDivElement>(null);
  const revealedRef = useRef(false); // prevent double-reveal

  // ── Contract reads ────────────────────────────────────────────────────────
  const { data: packPrice } = useReadContract({
    address: KICKMINT_CONTRACT_ADDRESS,
    abi: KICKMINT_ABI,
    functionName: "packPrice",
  });

  // ── Derived values (before useCallback) ──────────────────────────────────
  const priceEth = packPrice ? parseFloat(formatEther(packPrice)).toFixed(4) : "0.01";
  const priceToSend = packPrice ?? BigInt("10000000000000000"); // 0.01 ETH fallback
  const isProcessing = phase === "purchasing";

  // ── Write contract ────────────────────────────────────────────────────────
  const { writeContract, data: hash, reset: resetWrite } = useWriteContract();

  // ── Wait for receipt AND parse logs from it ───────────────────────────────
  const { data: receipt, isSuccess: txConfirmed } = useWaitForTransactionReceipt({
    hash,
    confirmations: 1,
  });

  // ── Key fix: parse PackOpened from receipt logs directly ──────────────────
  useEffect(() => {
    if (!txConfirmed || !receipt || revealedRef.current) return;

    // Look for PackOpened in the transaction logs
    for (const log of receipt.logs) {
      try {
        const decoded = decodeEventLog({
          abi: PACK_OPENED_ABI,
          data: log.data,
          topics: log.topics,
        });

        if (decoded.eventName === "PackOpened") {
          const ids = (decoded.args.stickerIds as bigint[]).map(Number);
          revealedRef.current = true;

          setOpenedIds(ids);
          setRevealedCount(0);
          setPhase("reveal");

          // Stagger card reveal
          ids.forEach((_, i) => {
            setTimeout(() => setRevealedCount(i + 1), 500 + i * 700);
          });

          // Confetti
          setTimeout(() => {
            if (confettiRef.current) spawnConfetti(confettiRef.current);
            window.navigator.vibrate?.([80, 40, 80, 40, 200]);
          }, 800);

          // Record in backend
          if (hash) {
            fetch("http://localhost:9000/api/pack/record", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                walletAddress: address,
                stickerIds: ids,
                txHash: hash,
              }),
            }).catch(() => {});
          }

          return; // found it, stop
        }
      } catch {
        // Not a PackOpened log — skip
      }
    }

    // If tx confirmed but no PackOpened found → keep waiting
    if (txStatus === "confirming") {
      setTxStatus("done");
    }
  }, [txConfirmed, receipt]);

  // When tx is confirmed but no immediate PackOpened
  useEffect(() => {
    if (txConfirmed && txStatus === "confirming" && !revealedRef.current) {
      setTxStatus("done");
    }
  }, [txConfirmed, txStatus]);

  // ── Buy handler ───────────────────────────────────────────────────────────
  const handleBuy = useCallback(() => {
    setTxError(null);
    setPhase("purchasing");
    setTxStatus("wallet");
    revealedRef.current = false;

    writeContract(
      {
        address: KICKMINT_CONTRACT_ADDRESS,
        abi: KICKMINT_ABI,
        functionName: "buyPack",
        value: priceToSend,
      },
      {
        onSuccess: () => setTxStatus("confirming"),
        onError: (err: Error) => {
          const msg = err.message || "";
          let readable = "Transação rejeitada.";
          if (msg.includes("User rejected") || msg.includes("user rejected")) {
            readable = "Você cancelou a transação na MetaMask.";
          } else if (msg.includes("insufficient funds")) {
            readable = "Saldo insuficiente de SepoliaETH.";
          } else if (msg.includes("execution reverted")) {
            readable = "Contrato rejeitou. Verifique o saldo.";
          }
          setTxError(readable);
          setPhase("store");
          setTxStatus("idle");
        },
      }
    );
  }, [priceToSend, writeContract]);

  const reset = () => {
    setPhase("store");
    setOpenedIds([]);
    setRevealedCount(0);
    setTxStatus("idle");
    setTxError(null);
    revealedRef.current = false;
    resetWrite();
  };

  // ── REVEAL PHASE ──────────────────────────────────────────────────────────
  if (phase === "reveal") {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/95 backdrop-blur-sm">
        <div ref={confettiRef} className="fixed inset-0 pointer-events-none z-40" />

        <motion.p
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-primary font-display font-extrabold text-2xl mb-10 tracking-tight"
        >
          🎉 Pacote Aberto!
        </motion.p>

        <div className="relative flex items-center justify-center" style={{ height: 340, width: "100%" }}>
          {openedIds.map((id, i) => {
            const isRevealed = i < revealedCount;
            return (
              <motion.div
                key={i}
                className="absolute"
                initial={{ y: 80, opacity: 0, scale: 0.5 }}
                animate={isRevealed ? { y: 0, opacity: 1, scale: 1 } : { y: 80, opacity: 0, scale: 0.5 }}
                transition={{ duration: 0.6, ease: [0.34, 1.56, 0.64, 1] }}
              >
                <NFTCard
                  id={id}
                  name={TOKEN_NAME[id] || `#${id}`}
                  rarity={TOKEN_RARITY[id] || "Comum"}
                  overall={TOKEN_OVERALL[id] || 75}
                  imageUrl={getImageUrl(id)}
                  size="md"
                  fanIndex={i}
                  fanTotal={openedIds.length}
                  revealed={isRevealed}
                />
              </motion.div>
            );
          })}
        </div>

        <AnimatePresence>
          {revealedCount >= openedIds.length && openedIds.length > 0 && (
            <motion.button
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ delay: 0.3 }}
              onClick={reset}
              className="mt-14 px-12 py-4 bg-white/10 hover:bg-white/20 border border-white/25 rounded-full font-mono font-bold text-sm uppercase tracking-widest text-white backdrop-blur-md transition-all active:scale-95"
            >
              COLETAR TUDO
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ── PURCHASING PHASE ──────────────────────────────────────────────────────
  if (phase === "purchasing") {
    const statusMap: Record<typeof txStatus, { title: string; sub: string }> = {
      wallet:     { title: "Confirme na MetaMask",          sub: "Aguardando sua assinatura..." },
      confirming: { title: "Confirmando na blockchain...",   sub: "Aguarde a transação ser minerada" },
      done:       { title: "Transação confirmada!",          sub: "Aguardando evento do contrato..." },
      idle:       { title: "Processando...",                 sub: "" },
    };
    const st = statusMap[txStatus];

    return (
      <div className="fixed inset-0 z-10 flex flex-col items-center justify-between pt-20 pb-32">
        <div className="flex-1 flex flex-col items-center justify-center gap-8">
          <div className="relative w-52 h-64">
            <motion.div
              className="absolute inset-0 rounded-2xl border-2 border-primary/40"
              animate={{ scale: [1, 1.08, 1], opacity: [0.4, 0.8, 0.4] }}
              transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/pack-elite.png" alt="Pacote" className="absolute inset-0 w-full h-full object-contain drop-shadow-[0_0_40px_rgba(78,222,163,0.4)] z-10" />
            <motion.div
              className="absolute inset-0 rounded-2xl border-t-2 border-r-2 border-primary/60 border-b-transparent border-l-transparent"
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
            />
          </div>

          <div className="text-center space-y-2">
            <p className="text-primary font-display font-bold text-lg">{st.title}</p>
            <p className="text-on-surface-variant text-sm font-mono">{st.sub}</p>

            <div className="flex items-center gap-3 justify-center mt-4">
              {(["wallet", "confirming", "done"] as const).map((step, i) => {
                const steps = ["wallet", "confirming", "done"] as const;
                const currentIdx = steps.indexOf(txStatus as "wallet" | "confirming" | "done");
                const isDone = currentIdx >= 0 && i < currentIdx;
                const isActive = i === currentIdx;
                return (
                  <div key={step} className="flex items-center gap-1">
                    <div className={`w-2 h-2 rounded-full transition-all duration-500 ${
                      isDone ? "bg-score-up" : isActive ? "bg-primary shadow-[0_0_8px_rgba(78,222,163,0.8)]" : "bg-outline-variant"
                    }`} />
                    {i < 2 && <div className={`w-6 h-0.5 transition-all duration-500 ${isDone ? "bg-score-up" : "bg-outline-variant"}`} />}
                  </div>
                );
              })}
            </div>
            <div className="flex gap-6 justify-center text-[10px] font-mono text-on-surface-variant mt-1">
              <span>Wallet</span><span>Blockchain</span><span>Confirmado</span>
            </div>
          </div>
        </div>

        <div className="w-full px-6">
          <div className="w-full py-5 rounded-2xl bg-surface-container border border-primary/20 flex items-center justify-center gap-3 opacity-60">
            <motion.span
              className="material-symbols-outlined text-primary"
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }}
            >
              refresh
            </motion.span>
            <span className="font-display font-bold text-base text-primary uppercase tracking-widest">
              PROCESSANDO...
            </span>
          </div>
        </div>
      </div>
    );
  }

  // ── STORE PHASE ───────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-10 flex flex-col items-center justify-between pt-20 pb-32">
      <div ref={confettiRef} className="fixed inset-0 pointer-events-none z-40" />

      <div className="flex-1 flex flex-col items-center justify-center gap-6 px-6 w-full">
        <motion.div
          className="relative w-52 h-64"
          animate={{ y: [0, -16, 0] }}
          transition={{ repeat: Infinity, duration: 3.5, ease: "easeInOut" }}
        >
          <div className="absolute inset-0 rounded-2xl bg-primary/15 blur-3xl scale-110 pointer-events-none" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pack-elite.png" alt="Pacote KickMint" className="w-full h-full object-contain drop-shadow-[0_0_40px_rgba(78,222,163,0.35)] relative z-10" />
        </motion.div>

        <div className="glass rounded-2xl p-5 w-full max-w-sm text-center space-y-3">
          <div>
            <h2 className="font-display font-extrabold text-xl text-primary uppercase tracking-tight">Pacote Elite</h2>
            <p className="text-on-surface-variant text-sm">3 Figurinhas • Raridades aleatórias via VRF</p>
          </div>

          <div className="flex items-baseline justify-center gap-2">
            <span className="font-mono font-bold text-4xl text-holo-gold">{priceEth}</span>
            <span className="text-on-surface-variant font-mono text-base">ETH</span>
          </div>

          <div className="flex gap-2 flex-wrap justify-center">
            {[
              { label: "Comum", pct: "70%", color: "bg-zinc-600" },
              { label: "Rara", pct: "20%", color: "bg-blue-500" },
              { label: "Épica", pct: "8%", color: "bg-neon-purple" },
              { label: "Lendária", pct: "2%", color: "bg-holo-gold" },
            ].map((r) => (
              <div key={r.label} className="flex items-center gap-1 bg-surface-container px-2 py-1 rounded-full">
                <span className={`w-2 h-2 rounded-full ${r.color}`} />
                <span className="text-[10px] font-mono text-on-surface-variant">{r.label} {r.pct}</span>
              </div>
            ))}
          </div>

          {txError && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 bg-score-down/10 border border-score-down/30 rounded-xl text-score-down text-xs font-mono text-left"
            >
              ⚠️ {txError}
            </motion.div>
          )}
        </div>
      </div>

      <div className="w-full px-6">
        <motion.button
          onClick={handleBuy}
          disabled={!address || isProcessing}
          whileTap={{ scale: 0.97 }}
          className={`
            w-full py-5 rounded-2xl font-display font-extrabold text-xl
            tracking-widest uppercase flex items-center justify-center gap-3
            transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed
            bg-primary text-black
            shadow-[0_0_40px_rgba(78,222,163,0.5)]
            hover:shadow-[0_0_60px_rgba(78,222,163,0.7)] hover:bg-primary-fixed
            active:scale-[0.98]
          `}
        >
          {!address ? (
            <><span className="material-symbols-outlined text-[22px]">account_balance_wallet</span>CONECTE SUA CARTEIRA</>
          ) : (
            <>COMPRAR E ABRIR<span className="material-symbols-outlined text-[22px]">shopping_cart</span></>
          )}
        </motion.button>

        {address && packPrice && (
          <p className="text-center text-on-surface-variant text-xs font-mono mt-3">
            Sepolia Testnet • {priceEth} ETH por pacote
          </p>
        )}
      </div>
    </div>
  );
}
