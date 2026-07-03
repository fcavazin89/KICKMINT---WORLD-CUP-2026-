"use client";

import { useState, useCallback } from "react";
import StickerUploader from "./StickerUploader";
import RarityTierEditor from "./RarityTierEditor";

interface AlbumFormProps {
  onDeploy: (params: {
    name: string;
    stickerURIs: string[];
    packPrice: bigint;
    stickersPerPack: number;
    rarityWeights: number[];
  }) => void;
  deploying: boolean;
}

export default function AlbumForm({ onDeploy, deploying }: AlbumFormProps) {
  const [name, setName] = useState("");
  const [packPrice, setPackPrice] = useState("");
  const [stickersPerPack, setStickersPerPack] = useState("3");
  const [rarityWeights, setRarityWeights] = useState<number[]>([70, 20, 8, 2]);
  const [stickerURIs, setStickerURIs] = useState<string[]>([]);

  const handleUpload = useCallback((uri: string) => {
    setStickerURIs((prev) => [...prev, uri]);
  }, []);

  const isValid =
    name.trim().length > 0 &&
    stickerURIs.length >= 1 &&
    parseFloat(packPrice) > 0 &&
    parseInt(stickersPerPack) >= 1 &&
    rarityWeights.reduce((a, b) => a + b, 0) === 100;

  const handleSubmit = () => {
    if (!isValid || deploying) return;
    onDeploy({
      name: name.trim(),
      stickerURIs,
      packPrice: BigInt(Math.floor(parseFloat(packPrice) * 1e18)),
      stickersPerPack: parseInt(stickersPerPack),
      rarityWeights,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-on-surface-variant">
          Nome do Álbum
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex: Futebol Clube 2025"
          className="w-full px-3 py-2 rounded-lg bg-surface border border-outline text-on-surface mt-1"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-on-surface-variant mb-2">
          Imagens das Figurinhas
        </label>
        {stickerURIs.map((uri, i) => (
          <p key={i} className="text-xs text-on-surface-variant truncate mb-1">
            Figurinha {i + 1}: {uri}
          </p>
        ))}
        <StickerUploader onUploadComplete={handleUpload} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-on-surface-variant">
            Preço do Pack (ETH)
          </label>
          <input
            type="number"
            step="0.001"
            min="0"
            value={packPrice}
            onChange={(e) => setPackPrice(e.target.value)}
            placeholder="0.01"
            className="w-full px-3 py-2 rounded-lg bg-surface border border-outline text-on-surface mt-1"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-on-surface-variant">
            Figurinhas por Pack
          </label>
          <input
            type="number"
            min="1"
            value={stickersPerPack}
            onChange={(e) => setStickersPerPack(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-surface border border-outline text-on-surface mt-1"
          />
        </div>
      </div>

      <RarityTierEditor onChange={setRarityWeights} />

      <button
        type="button"
        onClick={handleSubmit}
        disabled={!isValid || deploying}
        className={`w-full py-3 rounded-xl font-bold text-white transition ${
          isValid && !deploying
            ? "bg-primary hover:bg-primary-dark"
            : "bg-gray-600 cursor-not-allowed"
        }`}
      >
        {deploying ? (
          <span className="flex items-center justify-center gap-2">
            <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            Deployando...
          </span>
        ) : (
          "Deployar Álbum"
        )}
      </button>
    </div>
  );
}
