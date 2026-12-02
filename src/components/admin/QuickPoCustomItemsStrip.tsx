"use client";

import { AlertTriangle, Minus, Plus, Trash2 } from "lucide-react";
import {
  parseDecimalValue,
  parsePositiveIntValue,
} from "@/domain/numeric-input";
import { PO_UNIT_OPTIONS } from "@/domain/quick-po";
import { formatBaht } from "@/lib/format";
import type { PoProductOption } from "./po-ui-helpers";
import type { QuickOrderDraftRow } from "./quick-po-draft-types";

export function QuickPoDuplicateBanner({
  product,
  onUseExisting,
}: {
  product: PoProductOption;
  onUseExisting: () => void;
}) {
  return (
    <div className="rounded-xl border border-amber-500/50 bg-amber-950/30 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className="inline-flex items-center gap-1.5 text-amber-200">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        มีสินค้าชื่อนี้อยู่ในระบบแล้ว ({product.sku})
      </span>
      <button
        type="button"
        onClick={onUseExisting}
        className="px-3 py-1.5 rounded-lg bg-amber-400 text-[#1a1205] font-bold hover:brightness-110"
      >
        ใช้สินค้าตัวเดิมเข้า Ordering แทน
      </button>
    </div>
  );
}

export function QuickPoCustomItemsStrip({
  customRows,
  onUpdateRow,
  onRemoveRow,
}: {
  customRows: readonly QuickOrderDraftRow[];
  onUpdateRow: (key: string, patch: Partial<QuickOrderDraftRow>) => void;
  onRemoveRow: (key: string) => void;
}) {
  if (customRows.length === 0) return null;

  return (
    <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/15 p-3 space-y-2">
      <p className="text-xs font-bold text-cyan-300">
        รายการพิมพ์เองเฉพาะใบนี้ที่เพิ่มไว้ ({customRows.length} รายการ)
      </p>
      <div className="space-y-1.5">
        {customRows.map((row) => {
          const qty = parsePositiveIntValue(row.qtyText, 1);
          const price = parseDecimalValue(row.unitPriceText);
          return (
            <div
              key={row.key}
              className="rounded-xl px-3 py-2 border border-sb-line bg-sb-panel/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-sb-ink break-words">
                  {row.name}
                </p>
                <p className="text-[11px] text-sb-mute">
                  <span className="font-mono text-cyan-300">CUSTOM</span> ·{" "}
                  {price > 0 ? `อ้างอิง ${formatBaht(price)}` : "รอโรงงานใส่ราคา"}
                </p>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                <div className="inline-flex rounded-lg border border-sb-line overflow-hidden h-[34px]">
                  {PO_UNIT_OPTIONS.map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => onUpdateRow(row.key, { unitLabel: unit })}
                      className={`px-2.5 text-xs font-bold transition ${
                        row.unitLabel === unit
                          ? "bg-sb-pink text-[#1a1205]"
                          : "bg-sb-panel2 text-sb-mute hover:text-sb-ink"
                      }`}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
                <div className="inline-flex items-center rounded-lg border border-sb-pink/60 bg-[#0f0d0b] h-[34px]">
                  <button
                    type="button"
                    onClick={() =>
                      qty <= 1
                        ? onRemoveRow(row.key)
                        : onUpdateRow(row.key, { qtyText: String(qty - 1) })
                    }
                    className="w-8 h-full grid place-items-center text-sb-ink hover:text-sb-orange"
                    aria-label={qty <= 1 ? `ลบ ${row.name}` : `ลดจำนวน ${row.name}`}
                  >
                    {qty <= 1 ? (
                      <Trash2 className="w-3.5 h-3.5 text-sb-orange" />
                    ) : (
                      <Minus className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <span className="min-w-[28px] px-1 text-center text-xs font-extrabold text-sb-pink2">
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRow(row.key, { qtyText: String(qty + 1) })
                    }
                    className="w-8 h-full grid place-items-center text-sb-pink2"
                    aria-label={`เพิ่มจำนวน ${row.name}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
