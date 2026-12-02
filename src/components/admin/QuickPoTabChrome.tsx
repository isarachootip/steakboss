"use client";

import { ChevronRight, ListChecks, PackageSearch } from "lucide-react";
import type { QuickPoDraftTotals, QuickPoUnitSummary } from "@/domain/quick-po";
import { formatBaht } from "@/lib/format";

export type QuickPoTab = "product" | "ordering";

export function QuickPoTabBar({
  activeTab,
  lineCount,
  grandTotalBaht,
  onSelectTab,
}: {
  activeTab: QuickPoTab;
  lineCount: number;
  grandTotalBaht: number;
  onSelectTab: (tab: QuickPoTab) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="ขั้นตอนการสร้าง Quick PO"
      className="sticky top-2 z-20 grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-sb-bgDeep/95 backdrop-blur border border-sb-line shadow-lg"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "product"}
        onClick={() => onSelectTab("product")}
        className={`min-h-[46px] px-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
          activeTab === "product"
            ? "bg-sb-pink text-[#1a1205] shadow-sm"
            : "text-sb-ink/85 hover:bg-sb-panel2"
        }`}
      >
        <PackageSearch className="w-4 h-4 shrink-0" />
        <span>Product</span>
        <span className="hidden sm:inline text-xs font-normal opacity-80">
          (เลือกสินค้า)
        </span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "ordering"}
        onClick={() => onSelectTab("ordering")}
        className={`min-h-[46px] px-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition ${
          activeTab === "ordering"
            ? "bg-sb-pink text-[#1a1205] shadow-sm"
            : "text-sb-ink/85 hover:bg-sb-panel2"
        }`}
      >
        <ListChecks className="w-4 h-4 shrink-0" />
        <span>Ordering</span>
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
            activeTab === "ordering"
              ? "bg-black/20 text-[#1a1205]"
              : lineCount > 0
                ? "bg-sb-pink/20 text-sb-pink2"
                : "bg-sb-panel2 text-sb-mute"
          }`}
        >
          {lineCount}
        </span>
        {grandTotalBaht > 0 && (
          <span className="hidden xs:inline sm:inline text-xs font-semibold opacity-90">
            · {formatBaht(grandTotalBaht)}
          </span>
        )}
      </button>
    </div>
  );
}

export function QuickPoStickyFooterBar({
  summary,
  totals,
  onGoToOrdering,
}: {
  summary: QuickPoUnitSummary;
  totals: QuickPoDraftTotals;
  onGoToOrdering: () => void;
}) {
  return (
    <div className="fixed bottom-0 inset-x-0 lg:left-64 z-30 bg-sb-bgDeep/95 backdrop-blur border-t border-sb-line px-4 pt-3 pb-safe shadow-[0_-8px_24px_rgba(0,0,0,0.45)]">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs text-sb-mute truncate">
            เลือกแล้ว <strong className="text-sb-ink">{summary.lineCount} รายการ</strong>
            {summary.totalPieces > 0 ? ` · ${summary.totalPieces} ชิ้น` : ""}
            {summary.totalPacks > 0 ? ` · ${summary.totalPacks} แพ็ค` : ""}
          </p>
          <p className="font-display font-extrabold text-lg sm:text-xl text-sb-pink2 leading-tight">
            {formatBaht(totals.grandTotalBaht)}
            {totals.unpricedCount > 0 && (
              <span className="ml-2 text-[11px] font-sans font-normal text-amber-300">
                ({totals.unpricedCount} รายการรอราคา)
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToOrdering}
          className="sb-btn text-xs sm:text-sm px-4 sm:px-5 shrink-0"
        >
          ไปหน้า Ordering <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
