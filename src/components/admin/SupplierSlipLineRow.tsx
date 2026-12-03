"use client";

import { Trash2 } from "lucide-react";
import { multiplyBaht, roundBaht } from "@/domain/money";
import type { SlipLineImportAction } from "@/domain/supplier-slip-matcher";
import { formatBaht } from "@/lib/format";
import type { PurchaseOrderItemDto } from "@/services/purchase-order-mapper";
import type { EditableSlipRow } from "./supplier-slip-draft";

export function SupplierSlipLineRow({
  row,
  poItems,
  isDuplicatePoTarget,
  onChange,
  onRemove,
}: {
  row: EditableSlipRow;
  poItems: ReadonlyArray<PurchaseOrderItemDto>;
  isDuplicatePoTarget: boolean;
  onChange: (patch: Partial<EditableSlipRow>) => void;
  onRemove: () => void;
}) {
  const lineTotal = roundBaht(multiplyBaht(row.unitCostBaht || 0, Math.max(1, row.qty || 1)));
  const isInactive = row.action === "SKIP" || row.action === "SHIPPING";

  function handleActionChange(nextAction: SlipLineImportAction) {
    if (nextAction === "UPDATE_ITEM") {
      onChange({
        action: nextAction,
        matchedPoItemId: row.matchedPoItemId ?? poItems[0]?.id ?? null,
      });
    } else {
      onChange({ action: nextAction });
    }
  }

  return (
    <div
      className={`rounded-xl border p-2.5 space-y-2 text-xs ${
        isDuplicatePoTarget
          ? "border-sb-orange bg-red-950/20"
          : isInactive
            ? "border-sb-line/60 bg-sb-bgDeep/50 opacity-70"
            : "border-sb-line bg-sb-bgDeep"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={row.action}
          onChange={(e) => handleActionChange(e.target.value as SlipLineImportAction)}
          className="sb-input text-xs py-1 px-2 w-auto min-w-[138px]"
        >
          <option value="UPDATE_ITEM">แมตช์รายการ PO</option>
          <option value="ADD_ITEM">เพิ่มรายการใหม่</option>
          <option value="SHIPPING">ค่าขนส่ง (แยกช่อง)</option>
          <option value="SKIP">ข้ามรายการนี้</option>
        </select>

        {row.action === "UPDATE_ITEM" ? (
          <select
            value={row.matchedPoItemId ?? ""}
            onChange={(e) => onChange({ matchedPoItemId: e.target.value || null })}
            className="sb-input text-xs py-1 px-2 flex-1 min-w-[180px]"
          >
            <option value="">-- เลือกรายการใน PO --</option>
            {poItems.map((it) => (
              <option key={it.id} value={it.id}>
                {it.productNameSnapshot} (เดิม {it.orderedQty} {it.unitLabel})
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

        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 text-sb-mute hover:text-sb-orange"
          aria-label="ลบแถว"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {row.action === "UPDATE_ITEM" && row.receiptName && (
        <p className="text-[11px] text-sb-mute truncate">
          จากบิล: <span className="text-sb-ink">{row.receiptName}</span>
          {row.matchScore > 0 && row.matchScore < 1 && (
            <span className="ml-1.5 text-cyan-300">
              (ตรงกัน {Math.round(row.matchScore * 100)}%)
            </span>
          )}
        </p>
      )}

      {isDuplicatePoTarget && (
        <p className="text-[11px] text-sb-orange font-semibold">
          รายการ PO นี้ถูกจับคู่ซ้ำกับแถวอื่น กรุณาเปลี่ยนหรือเลือกข้าม
        </p>
      )}

      {row.action === "SHIPPING" ? (
        <p className="text-[11px] text-amber-300">
          ยอดรายการนี้ ({formatBaht(lineTotal)}) ถูกรวมไว้ในช่อง &quot;ค่าขนส่งโรงงาน&quot; ด้านล่างแล้ว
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
              onChange={(e) => onChange({ qty: Math.max(1, Math.floor(Number(e.target.value) || 1)) })}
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
              onChange={(e) => onChange({ unitCostBaht: Math.max(0, Number(e.target.value) || 0) })}
              className="sb-input text-xs py-1 px-2 text-right"
            />
          </label>
          {row.action === "ADD_ITEM" ? (
            <label className="space-y-0.5">
              <span className="text-[10px] text-sb-mute">หน่วย</span>
              <input
                type="text"
                value={row.unitLabel}
                onChange={(e) => onChange({ unitLabel: e.target.value })}
                className="sb-input text-xs py-1 px-2"
              />
            </label>
          ) : (
            <div className="space-y-0.5">
              <span className="text-[10px] text-sb-mute">หน่วย</span>
              <p className="py-1 text-sb-mute">{row.unitLabel}</p>
            </div>
          )}
          <div className="text-right">
            <span className="block text-[10px] text-sb-mute">รวมบรรทัด</span>
            <strong className="text-sm text-sb-pink2">{formatBaht(lineTotal)}</strong>
          </div>
        </div>
      )}
    </div>
  );
}
