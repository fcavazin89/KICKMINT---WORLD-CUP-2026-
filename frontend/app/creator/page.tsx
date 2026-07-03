"use client";

import { useState } from "react";
import { useAccount } from "wagmi";
import { useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import Navbar from "../../components/Navbar";
import BottomNav from "../../components/BottomNav";
import AnimatedBackground from "../../components/AnimatedBackground";
import AlbumForm from "../../components/AlbumForm";
import CreatorAlbumList from "../../components/CreatorAlbumList";
import { ALBUM_FACTORY_ADDRESS, ALBUM_FACTORY_ABI } from "../../config/web3";

const SEPOLIA_EXPLORER = "https://sepolia.etherscan.io";

export default function CreatorPage() {
  const { isConnected, address } = useAccount();
  const [deployParams, setDeployParams] = useState<any>(null);
  const [deployedAlbum, setDeployedAlbum] = useState<{
    address: string;
    txHash: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { writeContract, data: txHash, isPending } = useWriteContract();

  const { isSuccess } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  const handleDeploy = (params: any) => {
    setDeployParams(params);
    setError(null);
    setDeployedAlbum(null);

    writeContract(
      {
        address: ALBUM_FACTORY_ADDRESS,
        abi: ALBUM_FACTORY_ABI,
        functionName: "createAlbum",
        args: [
          params.name,
          params.stickerURIs,
          params.packPrice,
          BigInt(params.stickersPerPack),
          params.rarityWeights.map((w: number) => BigInt(w)),
        ],
      },
      {
        onError: (err: any) => {
          setError(err?.message || "Transação rejeitada ou falhou.");
        },
        onSuccess: (hash: `0x${string}`) => {
          // Wait for receipt to get the event
          const checkReceipt = async () => {
            // Poll for the AlbumCreated event
          };
          checkReceipt();
        },
      }
    );
  };

  return (
    <main className="min-h-screen bg-surface relative">
      <AnimatedBackground />
      <div className="relative z-10">
        <Navbar />
        <div className="pt-24 pb-28 px-4 max-w-2xl mx-auto">
          <h1 className="text-3xl font-display font-extrabold text-gradient-gold mb-2">
            Criar Álbum
          </h1>
          <p className="text-on-surface-variant text-sm mb-8">
            Deploy do seu álbum de figurinhas ERC-1155 na Sepolia
          </p>

          {!isConnected ? (
            <div className="text-center py-12">
              <p className="mb-4 text-on-surface-variant">
                Conecte sua carteira para criar álbuns
              </p>
              <ConnectButton />
            </div>
          ) : (
            <>
              <div className="glass rounded-2xl p-6 mb-8">
                <AlbumForm onDeploy={handleDeploy} deploying={isPending} />
              </div>

              {isPending && (
                <div className="text-center py-4">
                  <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <p className="text-sm text-on-surface-variant">
                    Aguardando confirmação da transação...
                  </p>
                  {txHash && (
                    <a
                      href={`${SEPOLIA_EXPLORER}/tx/${txHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline"
                    >
                      Ver no Etherscan
                    </a>
                  )}
                </div>
              )}

              {isSuccess && txHash && !deployedAlbum && (
                <div className="text-center py-4">
                  <p className="text-green-500 font-bold">Álbum deployado com sucesso!</p>
                  <a
                    href={`${SEPOLIA_EXPLORER}/tx/${txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline"
                  >
                    Ver transação no Etherscan
                  </a>
                </div>
              )}

              {error && (
                <div className="p-4 mb-4 rounded-xl bg-red-500/10 border border-red-500/30">
                  <p className="text-sm text-red-400">{error}</p>
                </div>
              )}

              {address && (
                <div className="mt-8">
                  <CreatorAlbumList creatorAddress={address} />
                </div>
              )}
            </>
          )}
        </div>
        <BottomNav active="perfil" onSelect={() => {}} badges={{}} />
      </div>
    </main>
  );
}
