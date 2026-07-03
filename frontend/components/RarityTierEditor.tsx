"use client";

import { useState, useCallback } from "react";

interface RarityTierEditorProps {
  onChange: (weights: number[]) => void;
}

export default function RarityTierEditor({ onChange }: RarityTierEditorProps) {
  const [tiers, setTiers] = useState<number[]>([70, 20, 8, 2]);

  const sum = tiers.reduce((a, b) => a + b, 0);

  const updateTier = useCallback((index: number, value: number) => {
    setTiers((prev) => {
      const next = [...prev];
      next[index] = Math.max(0, value);
      onChange(next);
      return next;
    });
  }, [onChange]);

  const addTier = useCallback(() => {
    setTiers((prev) => {
      const next = [...prev, 0];
      onChange(next);
      return next;
    });
  }, [onChange]);

  const removeTier = useCallback((index: number) => {
    setTiers((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== index);
      onChange(next);
      return next;
    });
  }, [onChange]);

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-on-surface-variant">
        Probabilidades de Raridade
      </label>
      {tiers.map((weight, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="text-sm text-on-surface-variant w-16">Tier {i + 1}</span>
          <input
            type="number"
            min={0}
            max={100}
            value={weight}
            onChange={(e) => updateTier(i, parseInt(e.target.value) || 0)}
            className="w-20 px-2 py-1 rounded bg-surface border border-outline text-on-surface text-sm"
          />
          <span className="text-xs text-on-surface-variant">%</span>
          {tiers.length > 1 && (
            <button
              type="button"
              onClick={() => removeTier(i)}
              className="text-red-400 text-sm hover:text-red-300"
            >
              Remover
            </button>
          )}
        </div>
      ))}
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">Soma:</span>
        <span className={`text-sm ${sum === 100 ? "text-green-500" : "text-red-500"}`}>
          {sum}
          {sum === 100 ? " ✓" : " (deve ser 100)"}
        </span>
      </div>
      <button
        type="button"
        onClick={addTier}
        className="text-sm text-primary hover:underline"
      >
        + Adicionar Tier
      </button>
    </div>
  );
}
