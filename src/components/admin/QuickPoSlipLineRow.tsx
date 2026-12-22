"use client";

import { Gift, Trash2 } from "lucide-react";
import { multiplyBaht, roundBaht } from "@/domain/money";
import {
  isFreebieSlipLine,
  type NewQuickPoSlipLineAction,
} from "@/domain/quick-po-slip-matcher";
import { formatBaht } from "@/lib/format";
import type { PoProductOption } from "./po-ui-helpers";
import type { EditableNewQuickPoSlipRow } from "./quick-po-slip-draft";

export function QuickPoSlipLineRow({
  row,
  productOptions,
  isDuplicateProduct,
  onChange,
  onRemove,
}: {
  row: EditableNewQuickPoSlipRow;
  productOptions: ReadonlyArray<PoProductOption>;
  isDuplicateProduct: boolean;
  onChange: (patch: Partial<EditableNewQuickPoSlipRow>) => void;
  onRemove: () => void;
}) {
  const lineTotal = roundBaht(
    multiplyBaht(row.unitCostBaht || 0, Math.max(1, row.qty || 1))
  );
  const isInactive = row.action === "SKIP" || row.action === "SHIPPING";
  const showFreebieBadge = !isInactive && isFreebieSlipLine(lineTotal);

  function handleActionChange(nextAction: NewQuickPoSlipLineAction) {
    if (nextAction === "IMPORT_CATALOG") {
      onChange({
        action: nextAction,
        matchedProductId: row.matchedProductId ?? productOptions[0]?.id ?? null,
      });
    } else {
      onChange({ action: nextAction });
    }
  }

  return (
    <div
      className={`rounded-xl border p-2.5 space-y-2 text-xs ${
        isDuplicateProduct
          ? "border-sb-orange bg-red-950/20"
          : isInactive
            ? "border-sb-line/60 bg-sb-bgDeep/50 opacity-70"
            : showFreebieBadge
              ? "border-emerald-500/40 bg-emerald-950/15"
              : "border-sb-line bg-sb-bgDeep"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={row.action}
          onChange={(e) => handleActionChange(e.target.value as NewQuickPoSlipLineAction)}
          className="sb-input text-xs py-1 px-2 w-auto min-w-[148px]"
        >
          <option value="IMPORT_CATALOG">แมตช์ SKU คลัง</option>
          <option value="IMPORT_CUSTOM">รายการอิสระ (CUSTOM)</option>
          <option value="SHIPPING">ค่าใช้จ่าย: ค่าส่ง/กล่อง</option>
          <option value="SKIP">ข้ามรายการนี้</option>
        </select>

        {row.action === "IMPORT_CATALOG" ? (
          <select
            value={row.matchedProductId ?? ""}
            onChange={(e) => onChange({ matchedProductId: e.target.value || null })}
            className="sb-input text-xs py-1 px-2 flex-1 min-w-[180px]"
          >
            <option value="">-- เลือกสินค้าในคลัง --</option>
            {productOptions.map((prod) => (
              <option key={prod.id} value={prod.id}>
                [{prod.sku}] {prod.name}
              </option>
            ))}
          </select>
        ) : (
          <input
            type="text"
            value={row.receiptName}
            onChange={(e) => onChange({ receiptName: e.target.value })}
            placeholder="ชื่อรายการสินค้าจากบิล"
            className="sb-input text-xs py-1 px-2 flex-1 min-w-[180px]"
          />
        )}

        {showFreebieBadge && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-900/60 text-emerald-200 border border-emerald-500/40 text-[10px] font-semibold">
            <Gift className="w-3 h-3" /> ของแถม ≤ ฿1
          </span>
        )}

        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 text-sb-mute hover:text-sb-orange"
          aria-label="ลบแถว"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {row.action === "IMPORT_CATALOG" && row.receiptName && (
        <p className="text-[11px] text-sb-mute truncate">
          จากบิล: <span className="text-sb-ink">{row.receiptName}</span>
          {row.matchScore > 0 && row.matchScore < 1 && (
            <span className="ml-1.5 text-cyan-300">
              (ตรงกัน {Math.round(row.matchScore * 100)}%)
            </span>
          )}
        </p>
      )}

      {isDuplicateProduct && (
        <p className="text-[11px] text-sb-orange font-semibold">
          สินค้า SKU นี้ถูกเลือกซ้ำกับแถวอื่น กรุณาเปลี่ยนเป็นรายการอิสระหรือเลือกข้าม
        </p>
      )}

      {row.action === "SHIPPING" ? (
        <p className="text-[11px] text-amber-300">
          ยอดรายการนี้ ({formatBaht(lineTotal)}) แยกเป็นค่าใช้จ่ายค่าขนส่ง/ค่ากล่องไว้ด้านล่างแล้ว (ไม่เพิ่มเข้าสต็อก)
        </p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 items-center">
          <label className="space-y-0.5">
            <span className="text-[10px] text-sb-mute">จำนวน</span>
            <input
              type="number"
              min={1}
              step={1}
              disabled={isInactive}
              value={row.qty}
              onChange={(e) =>
                onChange({ qty: Math.max(1, Math.floor(Number(e.target.value) || 1)) })
              }
              className="sb-input text-xs py-1 px-2 text-right"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-sb-mute">ทุน/หน่วย (฿)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              disabled={isInactive}
              value={row.unitCostBaht}
              onChange={(e) =>
                onChange({ unitCostBaht: Math.max(0, Number(e.target.value) || 0) })
              }
              className="sb-input text-xs py-1 px-2 text-right"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-sb-mute">หน่วย</span>
            <input
              type="text"
              disabled={isInactive}
              value={row.unitLabel}
              onChange={(e) => onChange({ unitLabel: e.target.value })}
              className="sb-input text-xs py-1 px-2"
            />
          </label>
          <div className="text-right">
            <span className="block text-[10px] text-sb-mute">รวมบรรทัด</span>
            <strong className="text-sm text-sb-pink2">{formatBaht(lineTotal)}</strong>
          </div>
        </div>
      )}
    </div>
  );
}
