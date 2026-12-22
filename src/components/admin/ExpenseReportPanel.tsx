"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Plus } from "lucide-react";
import { formatBaht } from "@/lib/format";
import type { ExpenseReportDto, OperatingExpenseDto } from "@/services/expense.service";
import type { ReportRange } from "@/services/report.service";
import { ExpenseFormModal } from "./ExpenseFormModal";
import { ExpenseReportTables } from "./ExpenseReportTables";
import {
  fetchExpenseReport,
  requestDeleteOperatingExpense,
} from "./expense-report-api";

export function ExpenseReportPanel() {
  const [range, setRange] = useState<ReportRange>("30d");
  const [report, setReport] = useState<ExpenseReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async (targetRange: ReportRange) => {
    setLoading(true);
    setErr(null);
    const res = await fetchExpenseReport(targetRange);
    setLoading(false);
    if (!res.ok) return setErr(res.error);
    setReport(res.report);
  }, []);

  useEffect(() => {
    void load(range);
  }, [range, load]);

  async function handleDelete(expense: OperatingExpenseDto) {
    if (!window.confirm(`ยืนยันลบรายการ "${expense.title}" (${formatBaht(expense.amountBaht)})?`)) {
      return;
    }
    setDeletingId(expense.id);
    const res = await requestDeleteOperatingExpense(expense.id);
    setDeletingId(null);
    if (!res.ok) return setErr(res.error);
    await load(range);
  }

  const maxCatTotal = Math.max(1, ...(report?.byCategory.map((c) => c.totalBaht) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {(["7d", "30d", "90d", "all"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border ${
                range === r ? "bg-sb-ink text-sb-bg border-sb-ink" : "border-sb-line"
              }`}
            >
              {r === "all" ? "ทั้งหมด" : r}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="sb-btn min-h-[38px] px-4 text-xs"
          >
            <Plus className="w-4 h-4" /> บันทึกค่าใช้จ่ายนอก PO
          </button>
          <a
            href={`/api/admin/reports/expenses/export?range=${range}`}
            className="sb-btn-dark min-h-[38px] px-4 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Export CSV
          </a>
        </div>
      </div>

      {err && (
        <div className="rounded-xl bg-red-950/50 border border-sb-orange/50 px-4 py-2.5 text-sm text-sb-orange">
          {err}
        </div>
      )}

      {loading && !report ? (
        <div className="sb-panel text-center text-sb-mute py-10">กำลังโหลดรายงานค่าใช้จ่าย...</div>
      ) : report ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sb-panel border-sb-orange/40 bg-red-950/15">
              <p className="text-xs text-sb-mute">รวมค่าใช้จ่ายทั้งหมด</p>
              <p className="font-display font-extrabold text-2xl text-sb-orange mt-1">
                {formatBaht(report.summary.grandTotalExpenseBaht)}
              </p>
              <p className="text-xs text-sb-mute mt-0.5">
                {report.summary.poShippingCount + report.summary.operatingExpenseCount} รายการ
              </p>
            </div>
            <div className="sb-panel border-amber-500/40 bg-amber-950/15">
              <p className="text-xs text-amber-200">ค่าขนส่ง / ค่ากล่องรวม</p>
              <p className="font-display font-extrabold text-2xl text-amber-300 mt-1">
                {formatBaht(report.summary.combinedShippingAndBoxBaht)}
              </p>
              <p className="text-xs text-sb-mute mt-0.5">
                PO {formatBaht(report.summary.poShippingTotalBaht)} + นอก PO{" "}
                {formatBaht(report.summary.operatingShippingAndPackagingBaht)}
              </p>
            </div>
            <div className="sb-panel">
              <p className="text-xs text-sb-mute">ค่าส่ง/กล่อง PO (รับภาระสุทธิ)</p>
              <p className="font-display font-extrabold text-2xl mt-1">
                {formatBaht(report.summary.poNetShippingCostBaht)}
              </p>
              <p className="text-xs text-sb-ok mt-0.5">
                เก็บคืนลูกค้า {formatBaht(report.summary.poCustomerShippingRecoveredBaht)}
              </p>
            </div>
            <div className="sb-panel">
              <p className="text-xs text-sb-mute">ค่าใช้จ่ายนอก PO ทั้งหมด</p>
              <p className="font-display font-extrabold text-2xl mt-1">
                {formatBaht(report.summary.operatingExpenseTotalBaht)}
              </p>
              <p className="text-xs text-sb-mute mt-0.5">
                {report.summary.operatingExpenseCount} รายการ
              </p>
            </div>
          </div>

          {report.byCategory.length > 0 && (
            <div className="sb-panel space-y-3">
              <h2 className="font-display font-bold text-lg">สรุปค่าใช้จ่ายแยกตามหมวดหมู่</h2>
              <div className="space-y-3">
                {report.byCategory.map((cat) => (
                  <div key={cat.category} className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span>
                        {cat.label} ({cat.count} รายการ)
                      </span>
                      <span className="font-bold">{formatBaht(cat.totalBaht)}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-sb-panel2 overflow-hidden">
                      <div
                        className="h-full bg-amber-400 rounded-full"
                        style={{ width: `${Math.round((cat.totalBaht / maxCatTotal) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <ExpenseReportTables
            operatingExpenses={report.operatingExpenses}
            poShippingRows={report.poShippingRows}
            deletingId={deletingId}
            onDeleteExpense={handleDelete}
          />
        </>
      ) : null}

      {showCreate && (
        <ExpenseFormModal
          onClose={() => setShowCreate(false)}
          onSaved={async () => {
            setShowCreate(false);
            await load(range);
          }}
        />
      )}
    </div>
  );
}
