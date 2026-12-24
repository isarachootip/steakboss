"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Plus } from "lucide-react";
import { formatBaht } from "@/lib/format";
import type { CashflowReportDto } from "@/services/cashflow.service";
import type { OperatingExpenseDto } from "@/services/expense.service";
import type { OperatingIncomeDto } from "@/services/income.service";
import type { ReportRange } from "@/services/report.service";
import { CashflowIncomeTables } from "./CashflowIncomeTables";
import { CashflowSummaryCards } from "./CashflowSummaryCards";
import { ExpenseFormModal } from "./ExpenseFormModal";
import { ExpenseReportTables } from "./ExpenseReportTables";
import { IncomeFormModal } from "./IncomeFormModal";
import { fetchCashflowReport, requestDeleteOperatingIncome } from "./cashflow-api";
import { requestDeleteOperatingExpense } from "./expense-report-api";

export function CashflowReportPanel({ dcId }: { dcId?: string }) {
  const [range, setRange] = useState<ReportRange>("30d");
  const [view, setView] = useState<"all" | "income" | "expense">("all");
  const [report, setReport] = useState<CashflowReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [showAddIncome, setShowAddIncome] = useState(false);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [deletingIncomeId, setDeletingIncomeId] = useState<string | null>(null);
  const [deletingExpenseId, setDeletingExpenseId] = useState<string | null>(null);

  const load = useCallback(
    async (targetRange: ReportRange) => {
      setLoading(true);
      setErr(null);
      const res = await fetchCashflowReport(targetRange, dcId);
      setLoading(false);
      if (!res.ok) return setErr(res.error);
      setReport(res.report);
    },
    [dcId]
  );

  useEffect(() => {
    void load(range);
  }, [range, load]);

  async function handleDeleteIncome(income: OperatingIncomeDto) {
    if (!window.confirm(`ยืนยันลบรายรับ "${income.title}" (${formatBaht(income.amountBaht)})?`)) return;
    setDeletingIncomeId(income.id);
    const res = await requestDeleteOperatingIncome(income.id);
    setDeletingIncomeId(null);
    if (!res.ok) return setErr(res.error);
    await load(range);
  }

  async function handleDeleteExpense(expense: OperatingExpenseDto) {
    if (!window.confirm(`ยืนยันลบรายจ่าย "${expense.title}" (${formatBaht(expense.amountBaht)})?`)) return;
    setDeletingExpenseId(expense.id);
    const res = await requestDeleteOperatingExpense(expense.id);
    setDeletingExpenseId(null);
    if (!res.ok) return setErr(res.error);
    await load(range);
  }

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
          <button type="button" onClick={() => setShowAddIncome(true)} className="sb-btn min-h-[38px] px-4 text-xs">
            <Plus className="w-4 h-4" /> บันทึกรายรับอื่นๆ
          </button>
          <button
            type="button"
            onClick={() => setShowAddExpense(true)}
            className="sb-btn-dark min-h-[38px] px-4 text-xs inline-flex items-center gap-1.5 border border-sb-orange/50 text-sb-orange"
          >
            <Plus className="w-4 h-4" /> บันทึกรายจ่าย
          </button>
          <a
            href={`/api/admin/reports/cashflow/export?range=${range}${dcId ? `&dcId=${encodeURIComponent(dcId)}` : ""}`}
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
        <div className="sb-panel text-center text-sb-mute py-10">กำลังโหลดบัญชีรายรับ–รายจ่าย...</div>
      ) : report ? (
        <>
          <CashflowSummaryCards report={report} range={range} />

          <div className="flex gap-2">
            {([
              { key: "all", label: "แสดงทั้งหมด" },
              { key: "income", label: "เฉพาะรายรับ" },
              { key: "expense", label: "เฉพาะรายจ่าย" },
            ] as const).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setView(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  view === t.key ? "bg-sb-ink text-sb-bg border-sb-ink" : "border-sb-line text-sb-mute"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {(view === "all" || view === "income") && (
            <CashflowIncomeTables
              manualIncomes={report.manualIncomes}
              autoIncomeRows={report.autoIncomeRows}
              deletingIncomeId={deletingIncomeId}
              onDeleteIncome={handleDeleteIncome}
            />
          )}
          {(view === "all" || view === "expense") && (
            <ExpenseReportTables
              operatingExpenses={report.expenses.operatingExpenses}
              poShippingRows={report.expenses.poShippingRows}
              deletingId={deletingExpenseId}
              onDeleteExpense={handleDeleteExpense}
            />
          )}
        </>
      ) : null}

      {showAddIncome && (
        <IncomeFormModal
          onClose={() => setShowAddIncome(false)}
          onSaved={async () => {
            setShowAddIncome(false);
            await load(range);
          }}
        />
      )}
      {showAddExpense && (
        <ExpenseFormModal
          onClose={() => setShowAddExpense(false)}
          onSaved={async () => {
            setShowAddExpense(false);
            await load(range);
          }}
        />
      )}
    </div>
  );
}
