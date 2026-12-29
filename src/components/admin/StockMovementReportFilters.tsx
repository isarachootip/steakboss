"use client";

import { Calendar, Search } from "lucide-react";
import type { StockReportRange } from "@/domain/stock-movement-report";
import type { StockMovementReportCategoryOption } from "@/services/stock-movement-report.service";

interface StockMovementReportFiltersProps {
  range: StockReportRange;
  from: string;
  to: string;
  categoryId: string;
  search: string;
  onlyMoved: boolean;
  categories: readonly StockMovementReportCategoryOption[];
  onSelectQuickRange: (range: Exclude<StockReportRange, "custom">) => void;
  onChangeFrom: (value: string) => void;
  onChangeTo: (value: string) => void;
  onChangeCategory: (value: string) => void;
  onChangeSearch: (value: string) => void;
  onToggleOnlyMoved: (checked: boolean) => void;
}

const QUICK_RANGES: readonly { key: Exclude<StockReportRange, "custom">; label: string }[] = [
  { key: "7d", label: "7 วัน" },
  { key: "30d", label: "30 วัน" },
  { key: "90d", label: "90 วัน" },
  { key: "all", label: "ทั้งหมด" },
];

export function StockMovementReportFilters({
  range,
  from,
  to,
  categoryId,
  search,
  onlyMoved,
  categories,
  onSelectQuickRange,
  onChangeFrom,
  onChangeTo,
  onChangeCategory,
  onChangeSearch,
  onToggleOnlyMoved,
}: StockMovementReportFiltersProps) {
  const dateInvalid = Boolean(from && to && from > to);

  return (
    <div className="sb-panel space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_RANGES.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectQuickRange(item.key)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition ${
                range === item.key
                  ? "bg-sb-ink text-sb-bg border-sb-ink"
                  : "border-sb-line text-sb-mute hover:text-sb-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-sb-mute font-semibold">
            <Calendar className="w-3.5 h-3.5" /> กำหนดเอง:
          </span>
          <input
            type="date"
            aria-label="วันที่เริ่มต้น"
            value={from}
            onChange={(e) => onChangeFrom(e.target.value)}
            className={`sb-input min-h-[36px] py-1 px-2.5 text-xs w-auto ${
              range === "custom" ? "border-sb-pink/70" : ""
            }`}
          />
          <span className="text-sb-mute">ถึง</span>
          <input
            type="date"
            aria-label="วันที่สิ้นสุด"
            value={to}
            onChange={(e) => onChangeTo(e.target.value)}
            className={`sb-input min-h-[36px] py-1 px-2.5 text-xs w-auto ${
              range === "custom" ? "border-sb-pink/70" : ""
            }`}
          />
        </div>
      </div>

      {dateInvalid && (
        <p className="text-xs text-sb-orange">
          วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น กรุณาเลือกช่วงวันที่ใหม่
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-sb-line/70">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-sb-mute absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="ค้นหาชื่อสินค้า หรือ SKU..."
            className="sb-input min-h-[38px] pl-9 py-1.5 text-xs w-full"
          />
        </div>

        <select
          value={categoryId}
          onChange={(e) => onChangeCategory(e.target.value)}
          aria-label="กรองตามหมวดหมู่"
          className="sb-input min-h-[38px] py-1.5 text-xs max-w-[210px]"
        >
          <option value="">ทุกหมวดหมู่</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 text-xs text-sb-ink cursor-pointer select-none px-2 py-1.5 rounded-lg border border-sb-line bg-sb-panel2/60">
          <input
            type="checkbox"
            checked={onlyMoved}
            onChange={(e) => onToggleOnlyMoved(e.target.checked)}
            className="accent-sb-pink w-3.5 h-3.5"
          />
          <span>เฉพาะสินค้าที่มีเคลื่อนไหว</span>
        </label>
      </div>
    </div>
  );
}
