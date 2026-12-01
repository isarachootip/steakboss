"use client";

import { Minus, Plus, Send, Trash2 } from "lucide-react";
import {
  PO_UNIT_OPTIONS,
  summarizeQuickPoUnits,
  type CustomerType,
  type PoUnitOption,
} from "@/domain/quick-po";

export interface QuickOrderDraftRow {
  key: string;
  productId: string | null;
  sku: string;
  name: string;
  packSize?: number;
  orderedQty: number;
  unitLabel: PoUnitOption;
  itemNote: string;
}

export interface QuickPoCustomerForm {
  customerName: string;
  customerPhone: string;
  supplierName: string;
  expectedDate: string;
  customerType: CustomerType;
  taxCompanyName: string;
  taxId: string;
  taxAddress: string;
  note: string;
}

export function QuickPoOrderSummaryPanel({
  rows,
  form,
  saving,
  err,
  onUpdateRow,
  onRemoveRow,
  onChangeForm,
  onSubmit,
}: {
  rows: QuickOrderDraftRow[];
  form: QuickPoCustomerForm;
  saving: boolean;
  err: string | null;
  onUpdateRow: (key: string, patch: Partial<QuickOrderDraftRow>) => void;
  onRemoveRow: (key: string) => void;
  onChangeForm: (patch: Partial<QuickPoCustomerForm>) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const summary = summarizeQuickPoUnits(rows);

  return (
    <form onSubmit={onSubmit} className="sb-panel space-y-4 lg:sticky lg:top-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sb-line pb-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
            หน้าจอยอดสั่ง (Live Summary)
          </p>
          <h2 className="font-display font-bold text-lg">รายการที่สั่งซื้อทั้งหมด</h2>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-full bg-sb-panel2 border border-sb-line">
            {summary.lineCount} รายการ
          </span>
          {summary.totalPieces > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-sb-pink/20 text-sb-pink2 border border-sb-pink/40">
              {summary.totalPieces} ชิ้น
            </span>
          )}
          {summary.totalPacks > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-amber-950/60 text-amber-300 border border-amber-500/40">
              {summary.totalPacks} แพ็ค
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-sb-line py-10 text-center text-sm text-sb-mute">
            ยังไม่มีรายการ — เลือกหมวดหมู่และกดเพิ่มสินค้าจากฝั่งซ้ายได้เลยครับ
          </div>
        ) : (
          rows.map((row, idx) => (
            <div
              key={row.key}
              className="rounded-xl bg-sb-bgDeep border border-sb-line p-2.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono text-sb-mute">{idx + 1}.</span>
                    <span className="font-mono text-[11px] text-sb-pink2 font-bold">
                      {row.sku}
                    </span>
                    {row.unitLabel === "แพ็ค" && row.packSize && row.packSize > 1 && (
                      <span className="text-[11px] text-amber-300">
                        (= {row.orderedQty * row.packSize} ชิ้น)
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-sb-ink truncate">{row.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveRow(row.key)}
                  className="text-sb-orange hover:opacity-80 p-1"
                  aria-label={`ลบ ${row.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-sb-line bg-sb-panel">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRow(row.key, {
                        orderedQty: Math.max(1, row.orderedQty - 1),
                      })
                    }
                    className="px-2 py-1 text-sb-mute hover:text-sb-ink"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    value={row.orderedQty}
                    onChange={(e) =>
                      onUpdateRow(row.key, {
                        orderedQty: Math.max(1, Number(e.target.value)),
                      })
                    }
                    className="w-14 bg-transparent text-center text-sm font-bold focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRow(row.key, { orderedQty: row.orderedQty + 1 })
                    }
                    className="px-2 py-1 text-sb-mute hover:text-sb-ink"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="inline-flex rounded-lg border border-sb-line overflow-hidden">
                  {PO_UNIT_OPTIONS.map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => onUpdateRow(row.key, { unitLabel: unit })}
                      className={`px-2.5 py-1 text-xs font-bold transition ${
                        row.unitLabel === unit
                          ? "bg-sb-pink text-black"
                          : "bg-sb-panel text-sb-mute hover:text-sb-ink"
                      }`}
                    >
                      {unit}
                    </button>
                  ))}
                </div>

                <input
                  value={row.itemNote}
                  onChange={(e) => onUpdateRow(row.key, { itemNote: e.target.value })}
                  placeholder="หมายเหตุแถวนี้..."
                  className="sb-input text-xs py-1 flex-1 min-w-[120px]"
                />
              </div>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-sb-line pt-3 space-y-2.5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            required
            value={form.customerName}
            onChange={(e) => onChangeForm({ customerName: e.target.value })}
            placeholder="ชื่อลูกค้า *"
            className="sb-input text-sm"
          />
          <input
            value={form.customerPhone}
            onChange={(e) => onChangeForm({ customerPhone: e.target.value })}
            placeholder="เบอร์โทรลูกค้า"
            className="sb-input text-sm"
          />
          <input
            required
            value={form.supplierName}
            onChange={(e) => onChangeForm({ supplierName: e.target.value })}
            placeholder="ส่งขอราคาที่ *"
            className="sb-input text-sm"
          />
          <input
            required
            type="date"
            value={form.expectedDate}
            onChange={(e) => onChangeForm({ expectedDate: e.target.value })}
            className="sb-input text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <span>ประเภทลูกค้า:</span>
          <label className="inline-flex items-center gap-1 cursor-pointer">
            <input
              type="radio"
              checked={form.customerType === "INDIVIDUAL"}
              onChange={() => onChangeForm({ customerType: "INDIVIDUAL" })}
            />
            <span>บุคคลธรรมดา (ไม่มี VAT)</span>
          </label>
          <label className="inline-flex items-center gap-1 cursor-pointer text-sb-pink2">
            <input
              type="radio"
              checked={form.customerType === "CORPORATE"}
              onChange={() => onChangeForm({ customerType: "CORPORATE" })}
            />
            <span>นิติบุคคล (VAT 7%)</span>
          </label>
        </div>

        {form.customerType === "CORPORATE" && (
          <div className="space-y-2">
            <input
              required
              value={form.taxCompanyName}
              onChange={(e) => onChangeForm({ taxCompanyName: e.target.value })}
              placeholder="ชื่อบริษัทสำหรับออกใบกำกับภาษี *"
              className="sb-input text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                value={form.taxId}
                onChange={(e) => onChangeForm({ taxId: e.target.value })}
                placeholder="เลขประจำตัวผู้เสียภาษี 13 หลัก"
                className="sb-input text-sm"
              />
              <input
                value={form.taxAddress}
                onChange={(e) => onChangeForm({ taxAddress: e.target.value })}
                placeholder="ที่อยู่ออกใบกำกับภาษี"
                className="sb-input text-sm"
              />
            </div>
          </div>
        )}

        <input
          value={form.note}
          onChange={(e) => onChangeForm({ note: e.target.value })}
          placeholder="หมายเหตุเพิ่มเติมถึง SteakBoss (ไม่บังคับ)"
          className="sb-input text-sm"
        />
      </div>

      {err && <p className="text-sm text-sb-orange font-semibold">{err}</p>}

      <button
        type="submit"
        disabled={saving || rows.length === 0}
        className="sb-btn w-full justify-center text-sm disabled:opacity-50"
      >
        <Send className="w-4 h-4" />
        {saving ? "กำลังสร้าง Quick PO..." : "สร้าง Quick PO & รับลิงก์ส่ง SteakBoss"}
      </button>
    </form>
  );
}
