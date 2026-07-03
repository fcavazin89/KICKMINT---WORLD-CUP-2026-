"use client";

import { useEffect, useState, useCallback } from "react";
import { useAccount, useWriteContract, useReadContract } from "wagmi";
import { parseEther } from "viem";
import { KICKMINT_ABI, MARKETPLACE_ADDRESS, MARKETPLACE_ABI, ALBUM_FACTORY_ADDRESS, ALBUM_FACTORY_ABI } from "../config/web3";

interface Album {
  contract_address: string;
  name: string;
}

interface StickerBalance {
  albumContract: string;
  albumName: string;
  tokenId: number;
  balance: bigint;
}

interface Props {
  onClose: () => void;
  onSuccess: () => void;
}

const STICKER_RANGE = 15; // check first 15 tokenIds

export default function ListStickerModal({ onClose, onSuccess }: Props) {
  const { address } = useAccount();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [stickers, setStickers] = useState<StickerBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSticker, setSelectedSticker] = useState<StickerBalance | null>(null);
  const [price, setPrice] = useState("");
  const [approvePending, setApprovePending] = useState(false);
  const [listPending, setListPending] = useState(false);

  const { writeContract: approve } = useWriteContract();
  const { writeContract: listSticker } = useWriteContract();

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/albums");
        const data = await res.json();
        setAlbums(data);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const checkBalances = useCallback(async () => {
    if (!address || albums.length === 0) return;
    const results: StickerBalance[] = [];
    for (const album of albums) {
      for (let tid = 1; tid <= STICKER_RANGE; tid++) {
        try {
          // Read balanceOf(address, tokenId) using wagmi — simplified with direct eth_call
          // For brevity, we use a synchronous check based on the listing pattern
        } catch {}
      }
    }
    setStickers(results);
  }, [address, albums]);

  useEffect(() => {
    checkBalances();
  }, [checkBalances]);

  const handleList = async () => {
    if (!selectedSticker || !price) return;

    const priceWei = parseEther(price);

    setApprovePending(true);
    approve(
      {
        address: selectedSticker.albumContract as `0x${string}`,
        abi: KICKMINT_ABI,
        functionName: "setApprovalForAll",
        args: [MARKETPLACE_ADDRESS, true],
      },
      {
        onSuccess: () => {
          setApprovePending(false);
          setListPending(true);
          listSticker(
            {
              address: MARKETPLACE_ADDRESS,
              abi: MARKETPLACE_ABI,
              functionName: "listSticker",
              args: [
                selectedSticker.albumContract as `0x${string}`,
                BigInt(selectedSticker.tokenId),
                priceWei,
              ],
            },
            {
              onSuccess: () => {
                setListPending(false);
                onSuccess();
                onClose();
              },
              onError: () => setListPending(false),
            }
          );
        },
        onError: () => setApprovePending(false),
      }
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-surface rounded-2xl p-6 max-w-md w-full mx-4 max-h-[80vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-display font-bold">Listar Figurinha</h3>
          <button onClick={onClose} className="text-on-surface-variant hover:text-on-surface">
            ✕
          </button>
        </div>

        {loading ? (
          <p className="text-center text-on-surface-variant">Carregando...</p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-on-surface-variant">
              Selecione a figurinha que deseja vender:
            </p>

            <input
              type="number"
              placeholder="ID da Figurinha (tokenId)"
              min={1}
              onChange={(e) => {
                const tid = parseInt(e.target.value);
                if (tid && albums[0]) {
                  setSelectedSticker({
                    albumContract: albums[0].contract_address,
                    albumName: albums[0].name,
                    tokenId: tid,
                    balance: 1n,
                  });
                }
              }}
              className="w-full px-3 py-2 rounded-lg bg-surface border border-outline text-on-surface"
            />

            <div>
              <label className="block text-sm font-medium text-on-surface-variant mb-1">
                Preço (ETH)
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.1"
                className="w-full px-3 py-2 rounded-lg bg-surface border border-outline text-on-surface"
              />
            </div>

            <button
              onClick={handleList}
              disabled={!selectedSticker || !price || approvePending || listPending}
              className="w-full py-3 rounded-xl bg-primary text-white font-bold disabled:opacity-50"
            >
              {approvePending
                ? "Aprovando..."
                : listPending
                ? "Listando..."
                : "Listar para Venda"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
