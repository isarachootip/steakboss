"use client";

import { formatBaht } from "@/lib/format";

export interface ProductPromoSummary {
  id: string;
  sku: string;
  name: string;
  priceBaht: number;
  categoryId: string;
  categoryName: string;
  categorySortOrder?: number;
  promotionPriceBaht: number | null;
  promotionStart: string | null;
  promotionEnd: string | null;
}

function formatThaiDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("th-TH", { day: "numeric", month: "short" });
}

interface PromotionProductChecklistProps {
  products: readonly ProductPromoSummary[];
  selectedIds: readonly string[];
  onToggle: (id: string) => void;
}

export function PromotionProductChecklist({
  products,
  selectedIds,
  onToggle,
}: PromotionProductChecklistProps) {
  return (
    <div className="max-h-72 overflow-y-auto border border-sb-line rounded-xl divide-y divide-sb-line/60">
      {products.length === 0 ? (
        <div className="p-4 text-center text-xs text-sb-mute">ไม่พบสินค้าในเงื่อนไขที่เลือก</div>
      ) : (
        products.map((p) => {
          const checked = selectedIds.includes(p.id);
          return (
            <label
              key={p.id}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm cursor-pointer hover:bg-sb-panel2/60 ${checked ? "bg-sb-gold/10" : ""}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(p.id)}
                  className="accent-sb-gold"
                />
                <div className="min-w-0">
                  <div className="font-medium text-sb-ink truncate">{p.name}</div>
                  <div className="text-[11px] text-sb-mute truncate">
                    {p.categoryName} · {p.sku}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <span className="text-sb-mute">ปกติ {formatBaht(Math.round(p.priceBaht))}</span>
                {p.promotionPriceBaht !== null && (
                  <span className="px-2 py-0.5 rounded-full bg-sb-orange/20 text-sb-orange font-bold">
                    โปร {formatBaht(Math.round(p.promotionPriceBaht))}
                    {p.promotionStart || p.promotionEnd
                      ? ` (${formatThaiDate(p.promotionStart)}–${formatThaiDate(p.promotionEnd)})`
                      : ""}
                  </span>
                )}
              </div>
            </label>
          );
        })
      )}
    </div>
  );
}
