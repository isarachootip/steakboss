"use client";

import { Plus, Send } from "lucide-react";
import type { QuickPoDraftTotals, QuickPoUnitSummary } from "@/domain/quick-po";
import { formatBaht } from "@/lib/format";
import type {
  QuickOrderDraftRow,
  QuickPoCustomerForm,
} from "./quick-po-draft-types";
import { QuickPoCustomerFields } from "./QuickPoCustomerFields";
import { QuickPoDraftItemCard } from "./QuickPoDraftItemCard";

export type { QuickOrderDraftRow, QuickPoCustomerForm };

export function QuickPoOrderSummaryPanel({
  rows,
  form,
  summary,
  totals,
  saving,
  err,
  onUpdateRow,
  onRemoveRow,
  onChangeForm,
  onBackToProducts,
  onSubmit,
}: {
  rows: QuickOrderDraftRow[];
  form: QuickPoCustomerForm;
  summary: QuickPoUnitSummary;
  totals: QuickPoDraftTotals;
  saving: boolean;
  err: string | null;
  onUpdateRow: (key: string, patch: Partial<QuickOrderDraftRow>) => void;
  onRemoveRow: (key: string) => void;
  onChangeForm: (patch: Partial<QuickPoCustomerForm>) => void;
  onBackToProducts: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
    >
      <section className="lg:col-span-7 sb-panel space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sb-line pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              Tab Ordering · รายการที่สั่ง & ราคาอ้างอิง
            </p>
            <h2 className="font-display font-bold text-lg">
              รายการส่งขอราคาโรงงาน SteakBoss
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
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
            <button
              type="button"
              onClick={onBackToProducts}
              className="sb-btn-dark text-xs min-h-[34px] px-3 text-sb-pink2"
            >
              <Plus className="w-3.5 h-3.5" /> เพิ่มสินค้าต่อ
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-sb-line bg-sb-bgDeep py-12 px-4 text-center space-y-3">
            <p className="text-sm text-sb-mute">
              ยังไม่มีรายการสั่งซื้อ — กลับไปเลือกสินค้าจาก Tab Product ได้เลยครับ
            </p>
            <button
              type="button"
              onClick={onBackToProducts}
              className="sb-btn text-xs"
            >
              <Plus className="w-4 h-4" /> ไปหน้า Product เพื่อเลือกสินค้า
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {rows.map((row, idx) => (
              <QuickPoDraftItemCard
                key={row.key}
                index={idx}
                row={row}
                onUpdate={(patch) => onUpdateRow(row.key, patch)}
                onRemove={() => onRemoveRow(row.key)}
              />
            ))}
          </div>
        )}
      </section>

      <aside className="lg:col-span-5 sb-panel space-y-4 lg:sticky lg:top-20">
        <div className="rounded-xl border border-sb-pink/40 bg-sb-bgDeep p-3.5 space-y-1.5 text-sm">
          <div className="flex items-center justify-between text-xs text-sb-mute">
            <span>
              ยอดรวมสินค้าอ้างอิง ({totals.pricedCount}/{summary.lineCount} รายการมีราคา)
            </span>
            <span className="font-semibold text-sb-ink">
              {formatBaht(totals.subtotalBaht)}
            </span>
          </div>
          {totals.vatRate > 0 && (
            <div className="flex items-center justify-between text-xs text-sb-mute">
              <span>VAT 7% (นิติบุคคล)</span>
              <span className="font-semibold text-sb-ink">
                {formatBaht(totals.vatAmountBaht)}
              </span>
            </div>
          )}
          <div className="flex items-baseline justify-between pt-2 border-t border-sb-line">
            <span className="font-display font-bold text-base">
              ยอดรวมเงินทั้งหมด (อ้างอิง)
            </span>
            <strong className="font-display font-extrabold text-2xl text-sb-pink2">
              {formatBaht(totals.grandTotalBaht)}
            </strong>
          </div>
          {totals.unpricedCount > 0 && (
            <p className="text-[11px] text-amber-300 pt-1">
              * มี {totals.unpricedCount} รายการที่ยังไม่มีราคาอ้างอิง (โรงงาน SteakBoss จะกรอกราคาเพิ่มเติมในลิงก์)
            </p>
          )}
        </div>

        <QuickPoCustomerFields form={form} onChange={onChangeForm} />

        {err && <p className="text-sm text-sb-orange font-semibold">{err}</p>}

        <button
          type="submit"
          disabled={saving || rows.length === 0}
          className="sb-btn w-full justify-center text-sm disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          {saving
            ? "กำลังสร้าง Quick PO..."
            : `ส่งขอราคาโรงงาน SteakBoss (${formatBaht(totals.grandTotalBaht)})`}
        </button>
      </aside>
    </form>
  );
}
