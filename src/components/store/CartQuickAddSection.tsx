"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import {
  selectCartQuickAddProducts,
  toQuickAddCartInput,
  type QuickAddCatalogProduct,
} from "@/domain/cart-upsell";
import {
  fetchQuickAddCatalog,
  getCachedQuickAddCatalog,
} from "@/lib/cart-quick-add-fetch";
import type { AddCartItemInput, CartItem } from "@/lib/cart-sync";
import { formatBaht } from "@/lib/format";

interface CartQuickAddSectionProps {
  items: readonly CartItem[];
  qualifiesWholesale: boolean;
  qualifiesRetail10: boolean;
  packsToWholesale: number;
  remainingFreeShipBaht: number;
  onQuickAdd: (item: AddCartItemInput) => void;
}

export function CartQuickAddSection({
  items,
  qualifiesWholesale,
  qualifiesRetail10,
  packsToWholesale,
  remainingFreeShipBaht,
  onQuickAdd,
}: CartQuickAddSectionProps) {
  const initialCached = getCachedQuickAddCatalog();
  const [catalog, setCatalog] = useState<QuickAddCatalogProduct[]>(initialCached ?? []);
  const [loading, setLoading] = useState(initialCached === null);

  useEffect(() => {
    let cancelled = false;
    fetchQuickAddCatalog().then((products) => {
      if (cancelled) return;
      setCatalog(products);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const recommendations = useMemo(() => {
    const cartIds = new Set(items.map((item) => item.productId));
    return selectCartQuickAddProducts(catalog, cartIds, {
      qualifiesWholesale,
      qualifiesRetail10,
      limit: 6,
    });
  }, [catalog, items, qualifiesWholesale, qualifiesRetail10]);

  if (!loading && recommendations.length === 0) return null;

  const hintText =
    packsToWholesale > 0
      ? `อีก ${packsToWholesale} ชิ้น ลด 10%`
      : remainingFreeShipBaht > 0
        ? `อีก ${formatBaht(remainingFreeShipBaht)} ส่งฟรี`
        : null;

  return (
    <section className="pt-4 border-t border-sb-line/80 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-display font-bold text-sb-ink">
          <Sparkles className="w-4 h-4 text-sb-pink2 shrink-0" />
          <span>หยิบเพิ่มได้เลย</span>
        </div>
        {hintText && (
          <span className="text-[11px] font-semibold text-sb-pink2 truncate">
            {hintText}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="w-[144px] h-[196px] shrink-0 rounded-xl bg-sb-panel2 border border-sb-line animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory">
          {recommendations.map(({ product, displayPriceBaht, originalPriceBaht, badgeLabel }) => (
            <div
              key={product.id}
              className="w-[144px] shrink-0 snap-start rounded-xl bg-sb-panel2 border border-sb-line overflow-hidden flex flex-col"
            >
              <div className="relative h-24 w-full bg-black overflow-hidden">
                <img
                  src={product.platedImgUrl}
                  alt={product.name}
                  className="w-full h-full object-cover object-top"
                  loading="lazy"
                />
                {badgeLabel && (
                  <span
                    className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-display font-bold ${
                      product.isOnPromotion
                        ? "bg-red-600 text-white"
                        : "bg-sb-pink text-[#1a1205]"
                    }`}
                  >
                    {badgeLabel}
                  </span>
                )}
              </div>

              <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold leading-snug line-clamp-2 min-h-[2rem]">
                    {product.name}
                  </p>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-display font-bold text-sm text-sb-ink">
                      {formatBaht(displayPriceBaht)}
                    </span>
                    {displayPriceBaht < originalPriceBaht && (
                      <span className="text-[11px] text-sb-mute line-through">
                        {formatBaht(originalPriceBaht)}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onQuickAdd(toQuickAddCartInput(product))}
                  className="w-full min-h-[34px] rounded-lg bg-sb-panel hover:bg-sb-line/60 border border-sb-gold/40 text-sb-pink2 text-xs font-display font-bold inline-flex items-center justify-center gap-1 active:scale-[0.98] transition"
                  aria-label={`เพิ่ม ${product.name} ลงตะกร้า`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่ม</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
