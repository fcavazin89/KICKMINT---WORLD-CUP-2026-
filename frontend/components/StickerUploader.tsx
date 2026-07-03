"use client";

import { useState, useRef, useCallback } from "react";

interface StickerUploaderProps {
  onUploadComplete: (uri: string) => void;
}

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/gif"];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

export default function StickerUploader({ onUploadComplete }: StickerUploaderProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    setError(null);

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Formato inválido. Use PNG, JPEG ou GIF.");
      return;
    }
    if (file.size > MAX_SIZE) {
      setError("Arquivo muito grande. Máximo 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.NEXT_PUBLIC_PINATA_JWT || ""}`,
        },
        body: formData,
      });

      if (!res.ok) {
        throw new Error("Pinata upload failed");
      }

      const data = await res.json();
      const uri = `ipfs://${data.IpfsHash}`;
      setPreview(URL.createObjectURL(file));
      onUploadComplete(uri);
    } catch {
      setError("Falha no upload da imagem. Tente novamente.");
    } finally {
      setUploading(false);
    }
  }, [onUploadComplete]);

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-on-surface-variant">
        Imagem da Figurinha
      </label>
      <input
        ref={inputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.gif"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
        className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-primary file:text-white file:cursor-pointer"
      />
      {uploading && <p className="text-sm text-on-surface-variant">Enviando para IPFS...</p>}
      {error && <p className="text-sm text-red-500">{error}</p>}
      {preview && (
        <img src={preview} alt="Preview" className="w-20 h-20 object-cover rounded-lg" />
      )}
    </div>
  );
}
