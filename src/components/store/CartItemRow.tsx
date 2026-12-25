"use client";

import { Minus, Plus } from "lucide-react";
import type { ResolvedCartPriceLine } from "@/domain/pricing";
import type { CartItem } from "@/lib/cart-sync";
import { formatBaht } from "@/lib/format";

interface CartItemRowProps {
  item: CartItem;
  resolvedLine?: ResolvedCartPriceLine;
  onSetQty: (productId: string, qty: number) => void;
}

const TIER_LABELS: Record<string, string> = {
  BULK: "โปรยกลัง",
  PROMO: "โปรโมชัน",
  RETAIL_10: "ลด 10%",
  WHOLESALE: "ราคาส่ง",
};

export function CartItemRow({ item, resolvedLine, onSetQty }: CartItemRowProps) {
  const unitBaht = resolvedLine?.unitPriceBaht ?? item.priceBaht;
  const lineBaht = resolvedLine?.lineTotalBaht ?? item.priceBaht * item.quantity;
  const tier = resolvedLine?.appliedTier ?? "RETAIL";
  const tierLabel = tier !== "RETAIL" ? TIER_LABELS[tier] ?? "ราคาส่ง" : null;

  return (
    <div className="grid grid-cols-[68px_1fr_auto] gap-3 items-center">
      <img
        src={item.imgUrl}
        alt={item.name}
        className="w-[68px] h-[68px] rounded-xl object-cover object-top bg-black"
      />
      <div className="min-w-0">
        <p className="font-semibold text-sm truncate">{item.name}</p>
        <p className="text-xs text-sb-mute flex items-center gap-1.5 flex-wrap">
          <span className="text-sb-ink font-semibold">{formatBaht(unitBaht)}</span>
          {unitBaht < item.priceBaht && (
            <span className="line-through opacity-60">{formatBaht(item.priceBaht)}</span>
          )}
          {tierLabel && (
            <span className="px-1.5 py-0.2 rounded bg-sb-pink/20 text-sb-pink2 text-[10px] font-bold">
              {tierLabel}
            </span>
          )}
          <span>· {item.weightGrams}g</span>
        </p>
        <div className="inline-flex items-center border border-sb-line rounded-full mt-1.5">
          <button
            type="button"
            onClick={() => onSetQty(item.productId, item.quantity - 1)}
            className="w-8 h-8 grid place-items-center"
            aria-label="ลดจำนวน"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="min-w-[26px] text-center text-sm font-bold">
            {item.quantity}
          </span>
          <button
            type="button"
            onClick={() => onSetQty(item.productId, item.quantity + 1)}
            className="w-8 h-8 grid place-items-center"
            aria-label="เพิ่มจำนวน"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <p className="font-display font-bold text-base whitespace-nowrap">
        {formatBaht(lineBaht)}
      </p>
    </div>
  );
}
