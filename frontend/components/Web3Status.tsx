"use client";

import { useAccount, useBalance, useReadContract, useChainId } from "wagmi";
import { sepolia } from "wagmi/chains";
import { formatEther } from "viem";
import { KICKMINT_CONTRACT_ADDRESS, KICKMINT_ABI } from "../config/web3";
import { motion } from "framer-motion";

/**
 * Diagnostic panel shown in the Perfil tab.
 * Shows wallet status, network, contract health, and VRF subscription status.
 */
export default function Web3Status() {
  const { address, isConnected, connector } = useAccount();
  const chainId = useChainId();
  const { data: balance } = useBalance({ address });

  const { data: packPrice } = useReadContract({
    address: KICKMINT_CONTRACT_ADDRESS,
    abi: KICKMINT_ABI,
    functionName: "packPrice",
    query: { enabled: isConnected },
  });

  const { data: subscriptionId } = useReadContract({
    address: KICKMINT_CONTRACT_ADDRESS,
    abi: KICKMINT_ABI,
    functionName: "s_subscriptionId",
    query: { enabled: isConnected },
  });

  const { data: owner } = useReadContract({
    address: KICKMINT_CONTRACT_ADDRESS,
    abi: KICKMINT_ABI,
    functionName: "owner",
    query: { enabled: isConnected },
  });

  const isCorrectNetwork = chainId === sepolia.id;
  const subIdNum = subscriptionId ? Number(subscriptionId) : 0;
  const vrfOk = subIdNum > 0;
  const isOwner =
    address && owner
      ? address.toLowerCase() === (owner as string).toLowerCase()
      : false;

  const StatusDot = ({ ok }: { ok: boolean }) => (
    <span
      className={`inline-block w-2.5 h-2.5 rounded-full flex-shrink-0 ${
        ok ? "bg-score-up shadow-[0_0_6px_rgba(34,197,94,0.6)]" : "bg-score-down shadow-[0_0_6px_rgba(239,68,68,0.6)]"
      }`}
    />
  );

  if (!isConnected) {
    return (
      <div className="glass rounded-xl p-6 text-center max-w-sm w-full mx-auto">
        <span
          className="material-symbols-outlined text-[64px] text-on-surface-variant mb-4 block"
          style={{ fontVariationSettings: "'FILL' 0" }}
        >
          account_circle
        </span>
        <p className="font-display font-bold text-on-surface mb-2">
          Conecte sua carteira
        </p>
        <p className="text-on-surface-variant text-sm">
          Use o botão no canto superior direito para conectar via MetaMask ou WalletConnect
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm mx-auto space-y-4">
      {/* Wallet card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-xl p-5"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
            <span
              className="material-symbols-outlined text-primary"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              account_balance_wallet
            </span>
          </div>
          <div>
            <p className="font-display font-bold text-sm text-on-surface">
              Carteira Conectada
            </p>
            <p className="text-on-surface-variant text-xs font-mono">
              {connector?.name || "Web3"}
            </p>
          </div>
          <div className="ml-auto">
            <StatusDot ok={true} />
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-on-surface-variant">Endereço</span>
            <span className="font-mono text-primary text-xs">
              {address?.slice(0, 6)}...{address?.slice(-4)}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-on-surface-variant">Saldo</span>
            <span className="font-mono text-on-surface">
              {balance ? `${parseFloat(formatEther(balance.value)).toFixed(4)} ETH` : "..."}
            </span>
          </div>
        </div>
      </motion.div>

      {/* Network card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="glass rounded-xl p-5"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
              language
            </span>
            <span className="font-display font-bold text-sm text-on-surface">
              Rede
            </span>
          </div>
          <StatusDot ok={isCorrectNetwork} />
        </div>

        <div className="flex justify-between items-center text-sm">
          <span className="text-on-surface-variant">Chain ID</span>
          <span
            className={`font-mono font-bold ${
              isCorrectNetwork ? "text-primary" : "text-score-down"
            }`}
          >
            {chainId} {isCorrectNetwork ? "(Sepolia ✓)" : "⚠️ Mude para Sepolia"}
          </span>
        </div>
      </motion.div>

      {/* Contract card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="glass rounded-xl p-5"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
              token
            </span>
            <span className="font-display font-bold text-sm text-on-surface">
              Smart Contract
            </span>
          </div>
          <StatusDot ok={!!packPrice} />
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-on-surface-variant">Endereço</span>
            <a
              href={`https://sepolia.etherscan.io/address/${KICKMINT_CONTRACT_ADDRESS}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-primary text-xs hover:underline"
            >
              {KICKMINT_CONTRACT_ADDRESS.slice(0, 6)}...
              {KICKMINT_CONTRACT_ADDRESS.slice(-4)} ↗
            </a>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-on-surface-variant">Preço do pack</span>
            <span className="font-mono text-on-surface">
              {packPrice ? `${parseFloat(formatEther(packPrice)).toFixed(4)} ETH` : "..."}
            </span>
          </div>
          {isOwner && (
            <div className="flex justify-between items-center">
              <span className="text-on-surface-variant">Role</span>
              <span className="font-mono text-holo-gold text-xs">OWNER 👑</span>
            </div>
          )}
        </div>
      </motion.div>

      {/* VRF card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className={`glass rounded-xl p-5 ${!vrfOk ? "border border-score-down/30" : ""}`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
              casino
            </span>
            <span className="font-display font-bold text-sm text-on-surface">
              Chainlink VRF
            </span>
          </div>
          <StatusDot ok={vrfOk} />
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-on-surface-variant">Subscription ID</span>
            <span
              className={`font-mono font-bold ${
                vrfOk ? "text-primary" : "text-score-down"
              }`}
            >
              {subscriptionId !== undefined ? subscriptionId.toString() : "..."}
            </span>
          </div>

          {!vrfOk && (
            <div className="mt-3 p-3 bg-score-down/10 border border-score-down/30 rounded-lg">
              <p className="text-score-down text-xs font-bold mb-1">
                ⚠️ VRF não configurado
              </p>
              <p className="text-on-surface-variant text-xs">
                O buyPack() vai falhar. Para corrigir:
              </p>
              <ol className="text-on-surface-variant text-xs mt-2 space-y-1 list-none">
                <li>1. Acesse{" "}
                  <a
                    href="https://vrf.chain.link/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline"
                  >
                    vrf.chain.link
                  </a>
                </li>
                <li>2. Crie uma Subscription em Sepolia</li>
                <li>3. Adicione o contrato como Consumer</li>
                <li>4. Obtenha LINK em{" "}
                  <a
                    href="https://faucets.chain.link/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline"
                  >
                    faucets.chain.link
                  </a>
                </li>
                <li>5. Financie a subscription com LINK</li>
                <li>6. Rode: <code className="bg-surface-container px-1 rounded">npx hardhat run scripts/set-subscription.ts --network sepolia</code></li>
              </ol>
            </div>
          )}

          {vrfOk && (
            <div className="mt-2 p-2 bg-score-up/10 border border-score-up/30 rounded-lg">
              <p className="text-score-up text-xs font-bold">
                ✅ VRF configurado — buyPack() está ativo!
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
