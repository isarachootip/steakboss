"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, PlusCircle, Search, X } from "lucide-react";
import {
  extractPoCategories,
  filterPoProducts,
} from "@/domain/po-product-search";
import type { PoUnitOption } from "@/domain/quick-po";
import { resolveEffectivePoCategory } from "@/domain/quick-po-draft";
import type { PoProductOption } from "./po-ui-helpers";
import type { KeyedSummaryBadge } from "./quick-po-draft-types";
import { QuickPoCatalogRow } from "./QuickPoCatalogRow";
import { QuickPoCustomItemForm } from "./QuickPoCustomItemForm";

export type { KeyedSummaryBadge };

export function QuickPoKeyPanel({
  productOptions,
  keyedByProductId,
  onAddCatalogProduct,
  onAdjustCatalogQty,
  onSwitchCatalogUnit,
  onAddCustomItem,
}: {
  productOptions: PoProductOption[];
  keyedByProductId: ReadonlyMap<string, KeyedSummaryBadge>;
  onAddCatalogProduct: (product: PoProductOption, unit: PoUnitOption) => void;
  onAdjustCatalogQty: (productId: string, delta: number) => void;
  onSwitchCatalogUnit: (productId: string, unit: PoUnitOption) => void;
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
  const [showCustomForm, setShowCustomForm] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const effectiveCategoryId = resolveEffectivePoCategory(
    selectedCategoryId,
    query
  );
  const hasSelection = effectiveCategoryId.length > 0;

  const visibleProducts = useMemo(
    () =>
      hasSelection
        ? filterPoProducts(productOptions, query, {
            categoryId: effectiveCategoryId,
            limit: 80,
          })
        : [],
    [effectiveCategoryId, hasSelection, productOptions, query]
  );

  function selectCategory(catId: string) {
    setSelectedCategoryId(catId);
    setQuery("");
    setTimeout(() => searchRef.current?.focus(), 0);
  }

  return (
    <section className="sb-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-sb-pink2">
            Tab Product · ข้อความล้วนไม่มีรูป
          </p>
          <h2 className="font-display font-bold text-lg mt-0.5">
            เลือกหมวดหมู่ ➔ ค้นหา ➔ กดเพิ่มสินค้า
          </h2>
        </div>
        {hasSelection && (
          <span className="text-xs text-sb-mute">
            แสดง {visibleProducts.length} รายการ
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-sb-mute">หมวดหมู่สินค้า</p>
        <div className="flex sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => {
            const active = effectiveCategoryId === cat.id;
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
              effectiveCategoryId === "ALL"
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
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="พิมพ์ค้นหาชื่อสินค้า หรือรหัส SKU ได้เลย (ค้นหาทุกหมวดให้อัตโนมัติ)..."
          className="sb-input text-sm pl-10 pr-9 w-full"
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

      <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-2.5">
        {!hasSelection ? (
          <p className="py-12 text-center text-sm text-sb-mute">
            แตะเลือกหมวดหมู่ด้านบน หรือพิมพ์ชื่อสินค้า/SKU ในช่องค้นหาได้เลยครับ
          </p>
        ) : visibleProducts.length === 0 ? (
          <p className="py-12 text-center text-sm text-sb-mute">
            ไม่พบสินค้าที่ตรงกับ &ldquo;{query.trim()}&rdquo; ในหมวดที่เลือก
          </p>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
            {visibleProducts.map((prod) => (
              <QuickPoCatalogRow
                key={prod.id}
                product={prod}
                keyed={keyedByProductId.get(prod.id)}
                onAdd={onAddCatalogProduct}
                onAdjustQty={onAdjustCatalogQty}
                onSwitchUnit={onSwitchCatalogUnit}
              />
            ))}
          </div>
        )}
      </div>

      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowCustomForm((prev) => !prev)}
          aria-expanded={showCustomForm}
          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-dashed border-sb-line bg-sb-bgDeep/70 text-xs font-semibold text-sb-pink2 flex items-center justify-between hover:border-sb-pink/50 transition"
        >
          <span className="inline-flex items-center gap-1.5">
            <PlusCircle className="w-4 h-4" /> เพิ่มสินค้านอกระบบ (พิมพ์ชื่อเอง)
          </span>
          {showCustomForm ? (
            <ChevronUp className="w-4 h-4 text-sb-mute" />
          ) : (
            <ChevronDown className="w-4 h-4 text-sb-mute" />
          )}
        </button>
        {showCustomForm && (
          <div className="mt-2">
            <QuickPoCustomItemForm onAddCustomItem={onAddCustomItem} />
          </div>
        )}
      </div>
    </section>
  );
}
