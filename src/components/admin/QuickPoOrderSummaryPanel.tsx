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

      <div className="rounded-xl border border-sb-line bg-sb-bgDeep max-h-[460px] overflow-auto">
        {rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-sb-mute">
            ยังไม่มีรายการ — เลือกหมวดหมู่และกดเพิ่มสินค้าจากฝั่งซ้ายได้เลยครับ
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10 bg-sb-panel border-b border-sb-line text-sb-mute">
              <tr>
                <th className="py-2 pl-2.5 pr-1 text-left w-7">#</th>
                <th className="py-2 px-1.5 text-left">รายการสินค้า</th>
                <th className="py-2 px-1.5 text-center w-24">จำนวน</th>
                <th className="py-2 px-1.5 text-center w-24">หน่วย</th>
                <th className="py-2 px-1.5 text-left w-32">หมายเหตุ</th>
                <th className="py-2 pl-1 pr-2 text-center w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-sb-line/70">
              {rows.map((row, idx) => (
                <tr key={row.key} className="hover:bg-sb-panel/40">
                  <td className="py-2 pl-2.5 pr-1 font-mono text-sb-mute align-middle">
                    {idx + 1}
                  </td>
                  <td className="py-2 px-1.5 align-middle min-w-[160px]">
                    <p className="text-xs font-semibold text-sb-ink leading-snug">
                      {row.name}
                    </p>
                    <p className="text-[10px] font-mono text-sb-mute">
                      {row.sku}
                      {row.unitLabel === "แพ็ค" && row.packSize && row.packSize > 1 && (
                        <span className="text-amber-300 font-sans ml-1">
                          (= {row.orderedQty * row.packSize} ชิ้น)
                        </span>
                      )}
                    </p>
                  </td>
                  <td className="py-2 px-1.5 align-middle">
                    <div className="inline-flex items-center rounded-md border border-sb-line bg-sb-panel mx-auto">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRow(row.key, {
                            orderedQty: Math.max(1, row.orderedQty - 1),
                          })
                        }
                        className="px-1.5 py-1 text-sb-mute hover:text-sb-ink"
                      >
                        <Minus className="w-3 h-3" />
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
                        className="w-10 bg-transparent text-center text-xs font-bold focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRow(row.key, { orderedQty: row.orderedQty + 1 })
                        }
                        className="px-1.5 py-1 text-sb-mute hover:text-sb-ink"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                  <td className="py-2 px-1.5 align-middle text-center">
                    <div className="inline-flex rounded-md border border-sb-line overflow-hidden">
                      {PO_UNIT_OPTIONS.map((unit) => (
                        <button
                          key={unit}
                          type="button"
                          onClick={() => onUpdateRow(row.key, { unitLabel: unit })}
                          className={`px-2 py-1 text-[11px] font-bold transition ${
                            row.unitLabel === unit
                              ? "bg-sb-pink text-black"
                              : "bg-sb-panel text-sb-mute hover:text-sb-ink"
                          }`}
                        >
                          {unit}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="py-2 px-1.5 align-middle">
                    <input
                      value={row.itemNote}
                      onChange={(e) => onUpdateRow(row.key, { itemNote: e.target.value })}
                      placeholder="หมายเหตุ..."
                      className="sb-input text-[11px] py-1 px-2 w-full"
                    />
                  </td>
                  <td className="py-2 pl-1 pr-2 align-middle text-center">
                    <button
                      type="button"
                      onClick={() => onRemoveRow(row.key)}
                      className="text-sb-orange hover:opacity-80 p-1"
                      aria-label={`ลบ ${row.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
