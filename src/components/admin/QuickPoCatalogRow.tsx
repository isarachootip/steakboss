"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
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
  onAdjustQty,
  onSwitchUnit,
}: {
  product: PoProductOption;
  keyed?: KeyedSummaryBadge;
  onAdd: (product: PoProductOption, unit: PoUnitOption) => void;
  onAdjustQty: (productId: string, delta: number) => void;
  onSwitchUnit: (productId: string, unit: PoUnitOption) => void;
}) {
  const refPrice = resolveQuickPoReferencePrice(product.wholesalePriceBaht);

  return (
    <div
      className={`rounded-xl px-3 py-2.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition ${
        keyed
          ? "bg-sb-panel border-sb-pink/70"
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
              ? `ราคาส่ง ${formatBaht(refPrice)}`
              : "ยังไม่มีราคาอ้างอิง"}
          </span>
          <span>· สต็อก {product.stockQty}</span>
          {product.packSize && product.packSize > 1 && (
            <span className="text-amber-300">· {product.packSize}ชิ้น/แพ็ค</span>
          )}
        </div>
      </div>

      {keyed ? (
        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-sb-line overflow-hidden h-[36px]">
            {PO_UNIT_OPTIONS.map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => onSwitchUnit(product.id, unit)}
                className={`px-2.5 text-xs font-bold transition ${
                  keyed.unitLabel === unit
                    ? "bg-sb-pink text-[#1a1205]"
                    : "bg-sb-panel2 text-sb-mute hover:text-sb-ink"
                }`}
              >
                {unit}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center rounded-lg border border-sb-pink/60 bg-[#0f0d0b] h-[36px]">
            <button
              type="button"
              onClick={() => onAdjustQty(product.id, -1)}
              className="w-9 h-full grid place-items-center text-sb-ink hover:text-sb-orange active:scale-95"
              aria-label={
                keyed.qty <= 1
                  ? `ลบ ${product.name} ออกจากรายการ`
                  : `ลดจำนวน ${product.name}`
              }
            >
              {keyed.qty <= 1 ? (
                <Trash2 className="w-3.5 h-3.5 text-sb-orange" />
              ) : (
                <Minus className="w-3.5 h-3.5" />
              )}
            </button>
            <span className="min-w-[32px] px-1 text-center text-sm font-extrabold text-sb-pink2">
              {keyed.qty}
            </span>
            <button
              type="button"
              onClick={() => onAdjustQty(product.id, 1)}
              className="w-9 h-full grid place-items-center text-sb-pink2 hover:brightness-125 active:scale-95"
              aria-label={`เพิ่มจำนวน ${product.name}`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 shrink-0">
          {PO_UNIT_OPTIONS.map((unit) => (
            <button
              key={unit}
              type="button"
              onClick={() => onAdd(product, unit)}
              className={`flex-1 sm:flex-none min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold border inline-flex items-center justify-center gap-1 active:scale-95 transition ${
                unit === "ชิ้น"
                  ? "bg-sb-panel2 border-sb-pink/50 text-sb-pink2 hover:bg-sb-pink/20"
                  : "bg-sb-panel2 border-amber-500/40 text-amber-300 hover:bg-amber-950/50"
              }`}
            >
              <Plus className="w-3.5 h-3.5" /> {unit}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
