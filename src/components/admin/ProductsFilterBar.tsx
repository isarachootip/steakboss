"use client";

import type {
  ProductStockCounts,
  ProductStockFilter,
} from "@/domain/product-csv-export";

export interface ProductCategoryOption {
  id: string;
  slug: string;
  name: string;
}

interface ProductsFilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  catFilter: string;
  onCatFilterChange: (value: string) => void;
  stockFilter: ProductStockFilter;
  onStockFilterChange: (value: ProductStockFilter) => void;
  categories: ProductCategoryOption[];
  stockCounts: ProductStockCounts;
  filteredCount: number;
  hasFilter: boolean;
  onResetFilters: () => void;
}

const STOCK_OPTIONS: Array<{
  value: ProductStockFilter;
  label: (c: ProductStockCounts) => string;
  activeClass: string;
}> = [
  {
    value: "all",
    label: (c) => `ทั้งหมด (${c.total})`,
    activeClass: "bg-sb-pink/20 border-sb-pink text-sb-pink2",
  },
  {
    value: "in_stock",
    label: (c) => `สต็อก > 0 (${c.inStock})`,
    activeClass: "bg-sb-ok/15 border-sb-ok text-sb-ok",
  },
  {
    value: "out_of_stock",
    label: (c) => `สต็อก = 0 (${c.outOfStock})`,
    activeClass: "bg-sb-orange/15 border-sb-orange text-sb-orange",
  },
];

export function ProductsFilterBar({
  search,
  onSearchChange,
  catFilter,
  onCatFilterChange,
  stockFilter,
  onStockFilterChange,
  categories,
  stockCounts,
  filteredCount,
  hasFilter,
  onResetFilters,
}: ProductsFilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        type="search"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="ค้นหาชื่อสินค้า หรือรหัส SKU..."
        className="sb-input max-w-xs text-sm"
      />
      <select
        value={catFilter}
        onChange={(e) => onCatFilterChange(e.target.value)}
        className="sb-input max-w-[240px] text-sm"
      >
        <option value="all">ทุกหมวดหมู่ ({stockCounts.total})</option>
        {categories.map((c) => (
          <option key={c.id} value={c.slug}>
            {c.name}
          </option>
        ))}
      </select>

      <div
        role="group"
        aria-label="กรองตามสถานะสต็อก"
        className="inline-flex flex-wrap items-center gap-1.5"
      >
        {STOCK_OPTIONS.map((opt) => {
          const isActive = stockFilter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={isActive}
              onClick={() => onStockFilterChange(opt.value)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                isActive
                  ? opt.activeClass
                  : "bg-sb-panel2 border-sb-line text-sb-mute hover:text-sb-ink hover:border-sb-mute/60"
              }`}
            >
              {opt.label(stockCounts)}
            </button>
          );
        })}
      </div>

      {hasFilter && (
        <div className="flex items-center gap-2 text-xs text-sb-mute ml-auto">
          <span>
            แสดง <strong className="text-sb-ink">{filteredCount}</strong> จาก{" "}
            {stockCounts.total} รายการ
          </span>
          <button
            type="button"
            onClick={onResetFilters}
            className="text-sb-pink2 hover:underline font-semibold"
          >
            ล้างตัวกรอง
          </button>
        </div>
      )}
    </div>
  );
}
