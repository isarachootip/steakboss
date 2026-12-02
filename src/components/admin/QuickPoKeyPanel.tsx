"use client";

import { useMemo, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, PlusCircle } from "lucide-react";
import { extractPoCategories, filterPoProducts } from "@/domain/po-product-search";
import type { PoUnitOption } from "@/domain/quick-po";
import { resolveEffectivePoCategory } from "@/domain/quick-po-draft";
import type { PoProductOption } from "./po-ui-helpers";
import type { KeyedSummaryBadge, QuickOrderDraftRow } from "./quick-po-draft-types";
import { QuickPoCatalogRow } from "./QuickPoCatalogRow";
import { QuickPoCategorySearchBar } from "./QuickPoCategorySearchBar";
import {
  QuickPoCustomItemForm,
  type QuickPoCategoryItem,
} from "./QuickPoCustomItemForm";
import { QuickPoCustomItemsStrip } from "./QuickPoCustomItemsStrip";

export type { KeyedSummaryBadge };

export function QuickPoKeyPanel({
  productOptions,
  categories,
  keyedByProductId,
  customRows,
  recentFeedback,
  onAddCatalogProduct,
  onAdjustCatalogQty,
  onSwitchCatalogUnit,
  onCreatedDraftProduct,
  onUseExistingProduct,
  onAddCustomItem,
  onUpdateCustomRow,
  onRemoveCustomRow,
}: {
  productOptions: PoProductOption[];
  categories: readonly QuickPoCategoryItem[];
  keyedByProductId: ReadonlyMap<string, KeyedSummaryBadge>;
  customRows: readonly QuickOrderDraftRow[];
  recentFeedback: string | null;
  onAddCatalogProduct: (product: PoProductOption, unit: PoUnitOption) => void;
  onAdjustCatalogQty: (productId: string, delta: number) => void;
  onSwitchCatalogUnit: (productId: string, unit: PoUnitOption) => void;
  onCreatedDraftProduct: (product: PoProductOption, qty: number, unit: PoUnitOption) => void;
  onUseExistingProduct: (product: PoProductOption, qty: number, unit: PoUnitOption) => void;
  onAddCustomItem: (name: string, qty: number, unit: PoUnitOption, unitCostBaht: number) => void;
  onUpdateCustomRow: (key: string, patch: Partial<QuickOrderDraftRow>) => void;
  onRemoveCustomRow: (key: string) => void;
}) {
  const pillCategories = useMemo(
    () => extractPoCategories(productOptions),
    [productOptions]
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [showCustomForm, setShowCustomForm] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const effectiveCategoryId = resolveEffectivePoCategory(selectedCategoryId, query);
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

  function handleCreatedDraft(prod: PoProductOption, qty: number, unit: PoUnitOption) {
    onCreatedDraftProduct(prod, qty, unit);
    if (prod.categoryId) setSelectedCategoryId(prod.categoryId);
    setQuery("");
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

      {recentFeedback && (
        <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/40 px-3.5 py-2 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
          <span>{recentFeedback}</span>
        </div>
      )}

      <QuickPoCategorySearchBar
        categories={pillCategories}
        totalProductCount={productOptions.length}
        effectiveCategoryId={effectiveCategoryId}
        query={query}
        searchRef={searchRef}
        onSelectCategory={selectCategory}
        onChangeQuery={setQuery}
      />

      <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-2.5">
        {!hasSelection ? (
          <p className="py-10 text-center text-sm text-sb-mute">
            แตะเลือกหมวดหมู่ด้านบน หรือพิมพ์ชื่อสินค้า/SKU ในช่องค้นหาได้เลยครับ
          </p>
        ) : visibleProducts.length === 0 ? (
          <p className="py-10 text-center text-sm text-sb-mute">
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

      <QuickPoCustomItemsStrip
        customRows={customRows}
        onUpdateRow={onUpdateCustomRow}
        onRemoveRow={onRemoveCustomRow}
      />

      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowCustomForm((prev) => !prev)}
          aria-expanded={showCustomForm}
          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-dashed border-sb-line bg-sb-bgDeep/70 text-xs font-semibold text-sb-pink2 flex items-center justify-between hover:border-sb-pink/50 transition"
        >
          <span className="inline-flex items-center gap-1.5">
            <PlusCircle className="w-4 h-4" /> เพิ่มสินค้าใหม่ / สินค้านอกระบบ
          </span>
          {showCustomForm ? (
            <ChevronUp className="w-4 h-4 text-sb-mute" />
          ) : (
            <ChevronDown className="w-4 h-4 text-sb-mute" />
          )}
        </button>
        {showCustomForm && (
          <div className="mt-2">
            <QuickPoCustomItemForm
              categories={categories}
              defaultCategoryId={
                selectedCategoryId && selectedCategoryId !== "ALL"
                  ? selectedCategoryId
                  : ""
              }
              productOptions={productOptions}
              onCreatedDraftProduct={handleCreatedDraft}
              onUseExistingProduct={onUseExistingProduct}
              onAddCustomItem={onAddCustomItem}
            />
          </div>
        )}
      </div>
    </section>
  );
}
