"use client";

import { useEffect, useState, useCallback } from "react";
import { useAccount, useWriteContract } from "wagmi";
import ListingCard from "./ListingCard";
import ListStickerModal from "./ListStickerModal";
import { MARKETPLACE_ADDRESS, MARKETPLACE_ABI } from "../config/web3";

interface Listing {
  id: number;
  listing_id: number;
  seller_address: string;
  album_contract: string;
  token_id: number;
  price: string;
  status: string;
  created_at: string;
  sold_at: string | null;
}

export default function P2PMarketplace() {
  const { address } = useAccount();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [showListModal, setShowListModal] = useState(false);

  const fetchListings = useCallback(async () => {
    try {
      const res = await fetch("/api/listings");
      if (res.ok) {
        const data = await res.json();
        setListings(data);
      }
    } catch {
      console.error("Failed to fetch listings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

  const handleTxSuccess = () => {
    fetchListings();
  };

  if (loading) {
    return (
      <div className="text-center py-12 text-on-surface-variant">
        Carregando listagens...
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-display font-bold">
          Figurinhas à venda ({listings.length})
        </h2>
        {address && (
          <button
            onClick={() => setShowListModal(true)}
            className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary-dark transition"
          >
            Listar Figurinha
          </button>
        )}
      </div>

      {listings.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant">
          <p className="text-lg mb-2">Nenhuma figurinha à venda</p>
          <p className="text-sm">
            Conecte sua carteira e liste suas figurinhas para começar
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {listings.map((listing) => (
            <ListingCard
              key={listing.listing_id}
              listing={listing}
              connectedAddress={address || "0x0"}
              onSuccess={handleTxSuccess}
            />
          ))}
        </div>
      )}

      {showListModal && (
        <ListStickerModal
          onClose={() => setShowListModal(false)}
          onSuccess={handleTxSuccess}
        />
      )}
    </div>
  );
}
