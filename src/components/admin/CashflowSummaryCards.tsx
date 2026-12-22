"use client";

import { formatBaht } from "@/lib/format";
import type { CashflowReportDto } from "@/services/cashflow.service";
import type { ReportRange } from "@/services/report.service";

export function CashflowSummaryCards({
  report,
  range,
}: {
  report: CashflowReportDto;
  range: ReportRange;
}) {
  const maxInc = Math.max(1, ...report.incomeByCategory.map((c) => c.totalBaht));
  const maxExp = Math.max(1, ...report.expenses.byCategory.map((c) => c.totalBaht));

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sb-panel border-emerald-700/40 bg-emerald-950/20">
          <p className="text-xs text-emerald-300">รายรับรวม (รับเงินแล้ว)</p>
          <p className="font-display font-extrabold text-2xl text-sb-ok mt-1">
            {formatBaht(report.summary.totalIncomeBaht)}
          </p>
          <p className="text-xs text-sb-mute mt-0.5">
            ออเดอร์/PO {formatBaht(report.summary.orderIncomeBaht + report.summary.quickPoIncomeBaht)} · อื่นๆ{" "}
            {formatBaht(report.summary.manualIncomeBaht)}
          </p>
          {report.summary.pendingReceivableBaht > 0 && (
            <p className="text-[11px] text-amber-300 mt-1">
              รอโอน/รอเก็บ COD: {formatBaht(report.summary.pendingReceivableBaht)} ({report.summary.pendingReceivableCount} รายการ)
            </p>
          )}
        </div>
        <div className="sb-panel border-sb-orange/40 bg-red-950/15">
          <p className="text-xs text-sb-mute">รายจ่ายรวมทั้งหมด</p>
          <p className="font-display font-extrabold text-2xl text-sb-orange mt-1">
            {formatBaht(report.summary.totalExpenseBaht)}
          </p>
          <p className="text-xs text-sb-mute mt-0.5">
            PO {formatBaht(report.expenses.summary.poShippingTotalBaht)} · นอก PO{" "}
            {formatBaht(report.expenses.summary.operatingExpenseTotalBaht)}
          </p>
        </div>
        <div
          className={`sb-panel ${
            report.summary.netCashflowBaht >= 0
              ? "border-emerald-600/40 bg-emerald-950/15"
              : "border-red-500/40 bg-red-950/20"
          }`}
        >
          <p className="text-xs text-sb-mute">คงเหลือสุทธิ (รายรับ − รายจ่าย)</p>
          <p
            className={`font-display font-extrabold text-2xl mt-1 ${
              report.summary.netCashflowBaht >= 0 ? "text-sb-ok" : "text-red-400"
            }`}
          >
            {formatBaht(report.summary.netCashflowBaht)}
          </p>
          <p className="text-xs text-sb-mute mt-0.5">
            กระแสเงินสดสุทธิช่วง {range === "all" ? "ทั้งหมด" : range}
          </p>
        </div>
        <div className="sb-panel border-amber-500/40 bg-amber-950/15">
          <p className="text-xs text-amber-200">ค่าขนส่ง / ค่ากล่องรวม</p>
          <p className="font-display font-extrabold text-2xl text-amber-300 mt-1">
            {formatBaht(report.summary.combinedShippingAndBoxBaht)}
          </p>
          <p className="text-xs text-sb-mute mt-0.5">
            PO {formatBaht(report.expenses.summary.poShippingTotalBaht)} + นอก PO{" "}
            {formatBaht(report.expenses.summary.operatingShippingAndPackagingBaht)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="sb-panel space-y-3">
          <h2 className="font-display font-bold text-base">สรุปรายรับตามหมวดหมู่</h2>
          {report.incomeByCategory.length === 0 ? (
            <p className="text-xs text-sb-mute py-4 text-center">ยังไม่มีรายรับในช่วงเวลานี้</p>
          ) : (
            report.incomeByCategory.map((cat) => (
              <div key={cat.category} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>{cat.label} ({cat.count})</span>
                  <span className="font-bold text-sb-ok">{formatBaht(cat.totalBaht)}</span>
                </div>
                <div className="h-2 rounded-full bg-sb-panel2 overflow-hidden">
                  <div
                    className="h-full bg-sb-ok rounded-full"
                    style={{ width: `${Math.round((cat.totalBaht / maxInc) * 100)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
        <div className="sb-panel space-y-3">
          <h2 className="font-display font-bold text-base">สรุปรายจ่ายตามหมวดหมู่</h2>
          {report.expenses.byCategory.length === 0 ? (
            <p className="text-xs text-sb-mute py-4 text-center">ยังไม่มีรายจ่ายในช่วงเวลานี้</p>
          ) : (
            report.expenses.byCategory.map((cat) => (
              <div key={cat.category} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>{cat.label} ({cat.count})</span>
                  <span className="font-bold text-sb-orange">{formatBaht(cat.totalBaht)}</span>
                </div>
                <div className="h-2 rounded-full bg-sb-panel2 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 rounded-full"
                    style={{ width: `${Math.round((cat.totalBaht / maxExp) * 100)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
