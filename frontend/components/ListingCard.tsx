"use client";

import { useState } from "react";
import { useWriteContract } from "wagmi";
import { formatEther } from "viem";
import { MARKETPLACE_ADDRESS, MARKETPLACE_ABI } from "../config/web3";

interface Listing {
  listing_id: number;
  seller_address: string;
  album_contract: string;
  token_id: number;
  price: string;
  status: string;
}

interface Props {
  listing: Listing;
  connectedAddress: string;
  onSuccess: () => void;
}

export default function ListingCard({ listing, connectedAddress, onSuccess }: Props) {
  const [buyPending, setBuyPending] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const isSeller = connectedAddress.toLowerCase() === listing.seller_address.toLowerCase();

  const { writeContract: buySticker } = useWriteContract();
  const { writeContract: cancelListing } = useWriteContract();

  const handleBuy = () => {
    setBuyPending(true);
    buySticker(
      {
        address: MARKETPLACE_ADDRESS,
        abi: MARKETPLACE_ABI,
        functionName: "buySticker",
        args: [BigInt(listing.listing_id)],
        value: BigInt(listing.price),
      },
      {
        onSuccess: () => {
          setBuyPending(false);
          onSuccess();
        },
        onError: () => setBuyPending(false),
      }
    );
  };

  const handleCancel = () => {
    setCancelPending(true);
    cancelListing(
      {
        address: MARKETPLACE_ADDRESS,
        abi: MARKETPLACE_ABI,
        functionName: "cancelListing",
        args: [BigInt(listing.listing_id)],
      },
      {
        onSuccess: () => {
          setCancelPending(false);
          onSuccess();
        },
        onError: () => setCancelPending(false),
      }
    );
  };

  return (
    <div className="glass rounded-2xl p-4 space-y-3">
      <div className="w-full aspect-square rounded-xl bg-surface flex items-center justify-center text-on-surface-variant text-sm">
        Figurinha #{listing.token_id}
      </div>

      <div>
        <p className="text-xs text-on-surface-variant font-mono truncate">
          {listing.album_contract.slice(0, 6)}...{listing.album_contract.slice(-4)}
        </p>
        <p className="text-xs text-on-surface-variant font-mono truncate">
          Seller: {listing.seller_address.slice(0, 6)}...{listing.seller_address.slice(-4)}
        </p>
      </div>

      <p className="text-lg font-bold text-gradient-gold">
        {formatEther(BigInt(listing.price))} ETH
      </p>

      <div className="flex gap-2">
        <button
          onClick={handleBuy}
          disabled={buyPending}
          className="flex-1 py-2 rounded-lg bg-primary text-white text-sm font-medium disabled:opacity-50"
        >
          {buyPending ? "..." : "Comprar"}
        </button>
        {isSeller && (
          <button
            onClick={handleCancel}
            disabled={cancelPending}
            className="px-3 py-2 rounded-lg bg-red-500/20 text-red-400 text-sm disabled:opacity-50"
          >
            {cancelPending ? "..." : "Cancelar"}
          </button>
        )}
      </div>
    </div>
  );
}
