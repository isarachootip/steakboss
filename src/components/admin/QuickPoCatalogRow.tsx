"use client";

import { Plus } from "lucide-react";
import {
  PO_UNIT_OPTIONS,
  resolveQuickPoReferencePrice,
  type PoUnitOption,
} from "@/domain/quick-po";
import { formatBaht } from "@/lib/format";
import type { PoProductOption } from "./po-ui-helpers";
import type { KeyedSummaryBadge } from "./quick-po-draft-types";

export function QuickPoCatalogRow({
  product,
  keyed,
  onAdd,
}: {
  product: PoProductOption;
  keyed?: KeyedSummaryBadge;
  onAdd: (product: PoProductOption, unit: PoUnitOption) => void;
}) {
  const refPrice = resolveQuickPoReferencePrice(product.wholesalePriceBaht);

  return (
    <div
      className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2.5 transition ${
        keyed
          ? "bg-sb-panel border-sb-pink/60"
          : "bg-sb-panel/40 border-sb-line/60 hover:border-sb-line"
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-sb-ink leading-snug break-words">
          {product.name}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-sb-mute">
          <span className="font-mono text-sb-pink2/90">{product.sku}</span>
          <span
            className={
              refPrice > 0 ? "font-bold text-emerald-300" : "text-sb-mute"
            }
          >
            {refPrice > 0
              ? `อ้างอิง ${formatBaht(refPrice)}`
              : "ยังไม่มีราคาอ้างอิง"}
          </span>
          <span>· สต็อก {product.stockQty}</span>
          {product.packSize && product.packSize > 1 && (
            <span className="text-amber-300">· {product.packSize}ชิ้น/แพ็ค</span>
          )}
          {keyed && (
            <span className="px-1.5 py-0.5 rounded-full bg-sb-pink/20 text-sb-pink2 font-bold">
              เพิ่มแล้ว ×{keyed.qty} {keyed.unitLabel}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 shrink-0">
        {PO_UNIT_OPTIONS.map((unit) => (
          <button
            key={unit}
            type="button"
            onClick={() => onAdd(product, unit)}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold border inline-flex items-center justify-center gap-1 active:scale-95 transition ${
              unit === "ชิ้น"
                ? "bg-sb-panel2 border-sb-pink/50 text-sb-pink2 hover:bg-sb-pink/20"
                : "bg-sb-panel2 border-amber-500/40 text-amber-300 hover:bg-amber-950/50"
            }`}
          >
            <Plus className="w-3.5 h-3.5" /> {unit}
          </button>
        ))}
      </div>
    </div>
  );
}
