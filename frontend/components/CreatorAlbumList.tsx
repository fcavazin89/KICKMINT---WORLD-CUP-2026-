"use client";

import { useEffect, useState } from "react";

interface Album {
  contract_address: string;
  creator_address: string;
  name: string;
  pack_price: string;
  stickers_per_pack: number;
  created_at: string;
  is_kickmint_album: boolean;
}

interface Props {
  creatorAddress: string;
}

export default function CreatorAlbumList({ creatorAddress }: Props) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/albums/${creatorAddress}`)
      .then((res) => res.json())
      .then(setAlbums)
      .catch(() => setAlbums([]))
      .finally(() => setLoading(false));
  }, [creatorAddress]);

  if (loading) {
    return (
      <div className="text-center py-8 text-on-surface-variant text-sm">
        Carregando álbuns...
      </div>
    );
  }

  if (albums.length === 0) {
    return (
      <div className="text-center py-8 text-on-surface-variant text-sm">
        Nenhum álbum criado ainda.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-display font-bold">Meus Álbuns</h3>
      {albums.map((album, i) => (
        <div
          key={i}
          className="p-4 rounded-xl bg-surface border border-outline"
        >
          <p className="font-bold text-on-surface">{album.name}</p>
          <p className="text-xs text-on-surface-variant font-mono truncate">
            {album.contract_address}
          </p>
          <div className="flex justify-between mt-2 text-sm text-on-surface-variant">
            <span>Preço: {album.pack_price} wei</span>
            <a
              href={`https://sepolia.etherscan.io/address/${album.contract_address}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              Etherscan →
            </a>
          </div>
        </div>
      ))}
    </div>
  );
}
