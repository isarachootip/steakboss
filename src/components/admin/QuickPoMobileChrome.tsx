"use client";

import { ChevronRight, ListChecks, Search } from "lucide-react";
import type { QuickPoDraftTotals, QuickPoUnitSummary } from "@/domain/quick-po";
import { formatBaht } from "@/lib/format";

export type QuickPoMobileTab = "pick" | "summary";

export function QuickPoMobileTabs({
  activeTab,
  lineCount,
  grandTotalBaht,
  onSelectTab,
}: {
  activeTab: QuickPoMobileTab;
  lineCount: number;
  grandTotalBaht: number;
  onSelectTab: (tab: QuickPoMobileTab) => void;
}) {
  return (
    <div className="lg:hidden sticky top-2 z-20 grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-sb-bgDeep/95 backdrop-blur border border-sb-line">
      <button
        type="button"
        onClick={() => onSelectTab("pick")}
        className={`min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
          activeTab === "pick"
            ? "bg-sb-pink text-[#1a1205]"
            : "text-sb-ink/80 hover:bg-sb-panel2"
        }`}
      >
        <Search className="w-3.5 h-3.5" /> 1. เลือกสินค้า
      </button>
      <button
        type="button"
        onClick={() => onSelectTab("summary")}
        className={`min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
          activeTab === "summary"
            ? "bg-sb-pink text-[#1a1205]"
            : "text-sb-ink/80 hover:bg-sb-panel2"
        }`}
      >
        <ListChecks className="w-3.5 h-3.5" />
        <span>2. รายการ ({lineCount})</span>
        {grandTotalBaht > 0 && (
          <span className="opacity-85">· {formatBaht(grandTotalBaht)}</span>
        )}
      </button>
    </div>
  );
}

export function QuickPoMobileStickyBar({
  summary,
  totals,
  onGoToSummary,
}: {
  summary: QuickPoUnitSummary;
  totals: QuickPoDraftTotals;
  onGoToSummary: () => void;
}) {
  return (
    <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-sb-bgDeep/95 backdrop-blur border-t border-sb-line px-4 pt-3 pb-safe">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] text-sb-mute truncate">
            {summary.lineCount} รายการ
            {summary.totalPieces > 0 ? ` · ${summary.totalPieces} ชิ้น` : ""}
            {summary.totalPacks > 0 ? ` · ${summary.totalPacks} แพ็ค` : ""}
          </p>
          <p className="font-display font-extrabold text-lg text-sb-pink2 leading-tight">
            {formatBaht(totals.grandTotalBaht)}
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToSummary}
          className="sb-btn text-xs px-4 shrink-0"
        >
          ดูรายการ & ส่ง PO <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
