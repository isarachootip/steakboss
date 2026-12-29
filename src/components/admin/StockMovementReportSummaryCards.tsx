"use client";

import { ArrowDownLeft, ArrowUpRight, Boxes, PackageCheck } from "lucide-react";
import type { StockMovementReportTotals } from "@/domain/stock-movement-report";

function formatQty(qty: number): string {
  return qty.toLocaleString("th-TH");
}

export function StockMovementReportSummaryCards({
  totals,
}: {
  totals: StockMovementReportTotals;
}) {
  const netSign = totals.netDelta > 0 ? "+" : "";

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="sb-panel">
        <p className="text-xs text-sb-mute inline-flex items-center gap-1.5">
          <Boxes className="w-3.5 h-3.5" /> ยอดยกมารวม
        </p>
        <p className="font-display font-extrabold text-2xl mt-1">
          {formatQty(totals.openingStock)}{" "}
          <span className="text-xs font-normal text-sb-mute">ซอง</span>
        </p>
        <p className="text-xs text-sb-mute mt-0.5">
          {totals.productCount} สินค้า (เคลื่อนไหว {totals.movedProductCount})
        </p>
      </div>

      <div className="sb-panel border-sb-ok/30">
        <p className="text-xs text-sb-ok font-semibold inline-flex items-center gap-1">
          <ArrowDownLeft className="w-3.5 h-3.5" /> รับเข้าทั้งหมด (IN)
        </p>
        <p className="font-display font-extrabold text-2xl text-sb-ok mt-1">
          +{formatQty(totals.totalIn)}
        </p>
        <p className="text-xs text-sb-mute mt-0.5">
          PO +{formatQty(totals.poIn)} · Adjust/คืน +{formatQty(totals.totalAdjustInDisplay)}
        </p>
      </div>

      <div className="sb-panel border-sb-orange/30">
        <p className="text-xs text-sb-orange font-semibold inline-flex items-center gap-1">
          <ArrowUpRight className="w-3.5 h-3.5" /> จ่ายออกทั้งหมด (OUT)
        </p>
        <p className="font-display font-extrabold text-2xl text-sb-orange mt-1">
          -{formatQty(totals.totalOut)}
        </p>
        <p className="text-xs text-sb-mute mt-0.5">
          Order -{formatQty(totals.orderOut)} · Adjust/ยกเลิก -{formatQty(totals.totalAdjustOutDisplay)}
        </p>
      </div>

      <div className="sb-panel">
        <p className="text-xs text-sb-mute inline-flex items-center gap-1.5">
          <PackageCheck className="w-3.5 h-3.5" /> คงเหลือปลายงวดรวม
        </p>
        <p className="font-display font-extrabold text-2xl mt-1">
          {formatQty(totals.closingStock)}{" "}
          <span className="text-xs font-normal text-sb-mute">ซอง</span>
        </p>
        <p className="text-xs text-sb-mute mt-0.5">
          สุทธิ{" "}
          <span
            className={
              totals.netDelta > 0
                ? "text-sb-ok font-semibold"
                : totals.netDelta < 0
                  ? "text-sb-orange font-semibold"
                  : ""
            }
          >
            {netSign}
            {formatQty(totals.netDelta)}
          </span>
          {totals.lowStockCount > 0 && (
            <span className="text-amber-300"> · ใกล้หมด {totals.lowStockCount} SKU</span>
          )}
        </p>
      </div>
    </div>
  );
}
