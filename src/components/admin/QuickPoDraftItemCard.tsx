"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { multiplyBaht, roundBaht } from "@/domain/money";
import {
  parseDecimalValue,
  parsePositiveIntValue,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
} from "@/domain/numeric-input";
import { PO_UNIT_OPTIONS } from "@/domain/quick-po";
import { formatBaht } from "@/lib/format";
import type { QuickOrderDraftRow } from "./quick-po-draft-types";

export function QuickPoDraftItemCard({
  index,
  row,
  onUpdate,
  onRemove,
}: {
  index: number;
  row: QuickOrderDraftRow;
  onUpdate: (patch: Partial<QuickOrderDraftRow>) => void;
  onRemove: () => void;
}) {
  const qty = parsePositiveIntValue(row.qtyText, 1);
  const unitPrice = parseDecimalValue(row.unitPriceText);
  const lineTotal = roundBaht(multiplyBaht(unitPrice, qty));

  return (
    <div className="rounded-xl border border-sb-line bg-sb-panel/60 p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-xs text-sb-mute shrink-0">
              {index + 1}.
            </span>
            <p className="text-sm font-bold text-sb-ink leading-snug break-words">
              {row.name}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 pl-4 text-[11px] text-sb-mute">
            <span className="font-mono text-sb-pink2/90">{row.sku}</span>
            {row.unitLabel === "แพ็ค" && row.packSize && row.packSize > 1 && (
              <span className="text-amber-300">
                · {qty * row.packSize} ชิ้น ({row.packSize}/แพ็ค)
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="w-8 h-8 rounded-lg bg-sb-panel2/80 text-sb-orange grid place-items-center shrink-0 hover:bg-sb-orange/20"
          aria-label={`ลบ ${row.name}`}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
        <div className="sm:col-span-6 flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-sb-line bg-[#0f0d0b] h-[42px] shrink-0">
            <button
              type="button"
              onClick={() =>
                onUpdate({ qtyText: String(Math.max(1, qty - 1)) })
              }
              className="w-9 h-full grid place-items-center text-sb-mute hover:text-sb-ink"
              aria-label="ลดจำนวน"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={row.qtyText}
              onChange={(e) =>
                onUpdate({ qtyText: sanitizeIntegerInput(e.target.value) })
              }
              onBlur={() =>
                onUpdate({
                  qtyText: String(parsePositiveIntValue(row.qtyText, 1)),
                })
              }
              aria-label={`จำนวน ${row.name}`}
              className="w-12 bg-transparent text-center text-sm font-bold focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onUpdate({ qtyText: String(qty + 1) })}
              className="w-9 h-full grid place-items-center text-sb-mute hover:text-sb-ink"
              aria-label="เพิ่มจำนวน"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="inline-flex rounded-xl border border-sb-line overflow-hidden h-[42px] flex-1">
            {PO_UNIT_OPTIONS.map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => onUpdate({ unitLabel: unit })}
                className={`flex-1 px-2 text-xs font-bold transition ${
                  row.unitLabel === unit
                    ? "bg-sb-pink text-black"
                    : "bg-sb-panel2 text-sb-mute hover:text-sb-ink"
                }`}
              >
                {unit}
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-6 flex items-center justify-between gap-2">
          <label className="flex-1 space-y-0.5">
            <span className="block text-[11px] text-sb-mute">
              ราคาอ้างอิง/หน่วย (฿)
              {row.hasCatalogRefPrice && (
                <span className="text-emerald-300 ml-1">· ราคาส่ง</span>
              )}
            </span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={row.unitPriceText}
              onChange={(e) =>
                onUpdate({
                  unitPriceText: sanitizeDecimalInput(e.target.value),
                })
              }
              placeholder="รอโรงงานกรอก"
              aria-label={`ราคาอ้างอิง ${row.name}`}
              className="sb-input text-sm text-right min-h-[40px] py-1.5 px-2.5"
            />
          </label>
          <div className="text-right min-w-[82px] pb-1.5">
            <span className="block text-[10px] text-sb-mute">รวมย่อย</span>
            <span
              className={`font-display font-bold text-sm ${
                unitPrice > 0 ? "text-sb-pink2" : "text-sb-mute"
              }`}
            >
              {unitPrice > 0 ? formatBaht(lineTotal) : "รอราคา"}
            </span>
          </div>
        </div>
      </div>

      <input
        value={row.itemNote}
        onChange={(e) => onUpdate({ itemNote: e.target.value })}
        placeholder="หมายเหตุรายการนี้ (ไม่บังคับ)..."
        className="sb-input text-xs min-h-[38px] py-1.5 px-3"
      />
    </div>
  );
}
