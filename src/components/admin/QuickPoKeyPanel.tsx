"use client";

import { useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import {
  extractPoCategories,
  filterPoProducts,
} from "@/domain/po-product-search";
import type { PoUnitOption } from "@/domain/quick-po";
import type { PoProductOption } from "./po-ui-helpers";
import type { KeyedSummaryBadge } from "./quick-po-draft-types";
import { QuickPoCatalogRow } from "./QuickPoCatalogRow";
import { QuickPoCustomItemForm } from "./QuickPoCustomItemForm";

export type { KeyedSummaryBadge };

export function QuickPoKeyPanel({
  productOptions,
  keyedByProductId,
  onAddCatalogProduct,
  onAddCustomItem,
}: {
  productOptions: PoProductOption[];
  keyedByProductId: ReadonlyMap<string, KeyedSummaryBadge>;
  onAddCatalogProduct: (product: PoProductOption, unit: PoUnitOption) => void;
  onAddCustomItem: (
    name: string,
    qty: number,
    unit: PoUnitOption,
    unitCostBaht: number
  ) => void;
}) {
  const categories = useMemo(
    () => extractPoCategories(productOptions),
    [productOptions]
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const hasCategory = selectedCategoryId.length > 0;
  const visibleProducts = useMemo(
    () =>
      hasCategory
        ? filterPoProducts(productOptions, query, {
            categoryId: selectedCategoryId,
            limit: 60,
          })
        : [],
    [hasCategory, productOptions, query, selectedCategoryId]
  );

  function selectCategory(catId: string) {
    setSelectedCategoryId(catId);
    setQuery("");
    setTimeout(() => searchRef.current?.focus(), 0);
  }

  return (
    <section className="sb-panel space-y-3.5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-sb-pink2">
          หน้าจอ Key สินค้า (ข้อความล้วน)
        </p>
        <h2 className="font-display font-bold text-lg mt-0.5">
          1. เลือกหมวดหมู่ ➔ 2. ค้นหาและกดเพิ่ม
        </h2>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-sb-mute">
          หมวดหมู่สินค้า
          {!hasCategory && (
            <span className="text-sb-pink2 ml-1.5">(เลือกหมวดหมู่ก่อน)</span>
          )}
        </p>
        <div className="flex lg:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => selectCategory(cat.id)}
                className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  active
                    ? "bg-sb-pink/20 border-sb-pink text-sb-pink2"
                    : "bg-sb-bgDeep border-sb-line text-sb-ink hover:border-sb-pink/50"
                }`}
              >
                {cat.name}{" "}
                <span className="text-[11px] opacity-75">({cat.count})</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => selectCategory("ALL")}
            className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              selectedCategoryId === "ALL"
                ? "bg-sb-pink/20 border-sb-pink text-sb-pink2"
                : "bg-sb-bgDeep border-sb-line text-sb-mute hover:text-sb-ink"
            }`}
          >
            ทุกหมวด ({productOptions.length})
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-sb-mute absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={searchRef}
          type="search"
          disabled={!hasCategory}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            hasCategory
              ? "พิมพ์ค้นหาชื่อสินค้า หรือรหัส SKU..."
              : "เลือกหมวดหมู่ด้านบนก่อน เพื่อค้นหาสินค้า..."
          }
          className="sb-input text-sm pl-10 pr-9 w-full disabled:opacity-50"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-sb-mute hover:text-sb-ink"
            aria-label="ล้างคำค้นหา"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-2 max-h-[52vh] lg:max-h-[460px] overflow-y-auto space-y-1.5">
        {!hasCategory ? (
          <p className="py-10 text-center text-xs text-sb-mute">
            แตะเลือกหมวดหมู่สินค้าด้านบน เพื่อค้นหาและกดเพิ่มรายการ
          </p>
        ) : visibleProducts.length === 0 ? (
          <p className="py-10 text-center text-xs text-sb-mute">
            ไม่พบสินค้าที่ตรงกับ &ldquo;{query.trim()}&rdquo; ในหมวดนี้
          </p>
        ) : (
          visibleProducts.map((prod) => (
            <QuickPoCatalogRow
              key={prod.id}
              product={prod}
              keyed={keyedByProductId.get(prod.id)}
              onAdd={onAddCatalogProduct}
            />
          ))
        )}
      </div>

      <QuickPoCustomItemForm onAddCustomItem={onAddCustomItem} />
    </section>
  );
}
