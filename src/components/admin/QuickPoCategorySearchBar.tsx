"use client";

import type { RefObject } from "react";
import { Search, X } from "lucide-react";
import type { PoCategoryOption } from "@/domain/po-product-search";

export function QuickPoCategorySearchBar({
  categories,
  totalProductCount,
  effectiveCategoryId,
  query,
  searchRef,
  onSelectCategory,
  onChangeQuery,
}: {
  categories: readonly PoCategoryOption[];
  totalProductCount: number;
  effectiveCategoryId: string;
  query: string;
  searchRef: RefObject<HTMLInputElement | null>;
  onSelectCategory: (catId: string) => void;
  onChangeQuery: (next: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-sb-mute">หมวดหมู่สินค้า</p>
        <div className="flex sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                effectiveCategoryId === cat.id
                  ? "bg-sb-pink/20 border-sb-pink text-sb-pink2"
                  : "bg-sb-bgDeep border-sb-line text-sb-ink hover:border-sb-pink/50"
              }`}
            >
              {cat.name}{" "}
              <span className="text-[11px] opacity-75">({cat.count})</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onSelectCategory("ALL")}
            className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              effectiveCategoryId === "ALL"
                ? "bg-sb-pink/20 border-sb-pink text-sb-pink2"
                : "bg-sb-bgDeep border-sb-line text-sb-mute hover:text-sb-ink"
            }`}
          >
            ทุกหมวด ({totalProductCount})
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-sb-mute absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
          placeholder="พิมพ์ค้นหาชื่อสินค้า หรือรหัส SKU ได้เลย (ค้นหาทุกหมวดให้อัตโนมัติ)..."
          className="sb-input text-sm pl-10 pr-9 w-full"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            onClick={() => onChangeQuery("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-sb-mute hover:text-sb-ink"
            aria-label="ล้างคำค้นหา"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
