"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { formatBaht } from "@/lib/format";
import type { CampaignSkuRow, SkuProductOption } from "./PromotionSkuEditor";

interface PromotionSelectedSkuListProps {
  items: readonly CampaignSkuRow[];
  productMap: ReadonlyMap<string, SkuProductOption>;
  onUpdatePrice: (productId: string, rawValue: string) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (productId: string) => void;
}

export function PromotionSelectedSkuList({
  items,
  productMap,
  onUpdatePrice,
  onMove,
  onRemove,
}: PromotionSelectedSkuListProps) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-2">
      {items.map((row, idx) => {
        const p = productMap.get(row.productId);
        if (!p) return null;
        return (
          <div
            key={row.productId}
            className="flex flex-wrap items-center justify-between gap-3 bg-sb-panel p-2.5 rounded-xl border border-sb-line"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span className="w-6 h-6 rounded-full bg-sb-gold text-[#1a1205] text-xs font-extrabold grid place-items-center shrink-0">
                {idx + 1}
              </span>
              <img
                src={p.image}
                alt={p.name}
                className="w-10 h-10 rounded-lg object-cover bg-black shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-sb-ink truncate">{p.name}</div>
                <div className="text-xs text-sb-mute">
                  {p.categoryName} · {p.sku} · ราคาปกติ {formatBaht(Math.round(p.priceBaht))}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-sb-orange">ราคาโปร (฿)</label>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={Math.round(row.promoPriceBaht)}
                onChange={(e) => onUpdatePrice(row.productId, e.target.value)}
                className="w-24 rounded-lg border border-sb-orange/50 bg-[#0f0d0b] px-2.5 py-1.5 text-sm font-bold text-sb-orange text-right"
              />
              <button
                type="button"
                onClick={() => onMove(idx, -1)}
                disabled={idx === 0}
                className="p-1 text-sb-mute hover:text-sb-ink disabled:opacity-30"
                title="เลื่อนขึ้น"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onMove(idx, 1)}
                disabled={idx === items.length - 1}
                className="p-1 text-sb-mute hover:text-sb-ink disabled:opacity-30"
                title="เลื่อนลง"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onRemove(row.productId)}
                className="p-1 text-red-400 hover:text-red-300"
                title="ลบออก"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
