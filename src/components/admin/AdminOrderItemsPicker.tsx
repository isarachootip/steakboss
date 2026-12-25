"use client";

import { useMemo, useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { formatBaht } from "@/lib/format";
import {
  addPromotionCampaignLines,
  buildActiveOrderPromotions,
  countOrderPromoProducts,
  extractOrderPickerCategories,
  filterOrderPickerProducts,
  upsertAdminOrderLine,
  type AdminCatalogProductOption,
  type AdminOrderCatalogFilter,
  type AdminOrderCategoryInput,
  type AdminOrderDraftLine,
  type AdminOrderPromotionEntry,
} from "@/domain/admin-order-catalog";
import type { PromotionDto } from "@/domain/promotion-types";
import { AdminOrderCatalogFilters } from "./AdminOrderCatalogFilters";
import { AdminOrderSelectedLines } from "./AdminOrderSelectedLines";

export type {
  AdminCatalogProductOption,
  AdminOrderCategoryInput,
  AdminOrderDraftLine,
} from "@/domain/admin-order-catalog";

export function AdminOrderItemsPicker({
  products,
  categories = [],
  promotions = [],
  lines,
  onChange,
}: {
  products: readonly AdminCatalogProductOption[];
  categories?: readonly AdminOrderCategoryInput[];
  promotions?: readonly PromotionDto[];
  lines: readonly AdminOrderDraftLine[];
  onChange: (next: AdminOrderDraftLine[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AdminOrderCatalogFilter>({ kind: "ALL" });

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const lineQtyMap = useMemo(() => new Map(lines.map((l) => [l.productId, l.quantity])), [lines]);
  const categoryOptions = useMemo(
    () => extractOrderPickerCategories(products, categories),
    [products, categories]
  );
  const activePromotions = useMemo(
    () => buildActiveOrderPromotions(promotions, products),
    [promotions, products]
  );
  const promotionTitleMap = useMemo(
    () => new Map(activePromotions.map((p) => [p.id, p.title])),
    [activePromotions]
  );
  const promoProductCount = useMemo(
    () => countOrderPromoProducts(products, activePromotions),
    [products, activePromotions]
  );
  const filtered = useMemo(
    () => filterOrderPickerProducts({ products, filter, query, activePromotions }),
    [products, filter, query, activePromotions]
  );

  function addProduct(productId: string, promotionId?: string | null) {
    onChange(upsertAdminOrderLine(lines, productId, promotionId));
  }

  function addCampaignAll(campaign: AdminOrderPromotionEntry) {
    onChange(addPromotionCampaignLines(lines, campaign));
  }

  function setQty(productId: string, qty: number) {
    if (qty <= 0) {
      onChange(lines.filter((l) => l.productId !== productId));
      return;
    }
    onChange(
      lines.map((l) =>
        l.productId === productId ? { ...l, quantity: Math.min(100, qty) } : l
      )
    );
  }

  return (
    <div className="space-y-3 rounded-2xl bg-sb-panel2/60 border border-sb-line p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-display font-bold text-sb-pink2">
          2. เลือกรายการสินค้า ({lines.reduce((s, l) => s + l.quantity, 0)} แพ็ค)
        </p>
        <span className="text-[11px] text-sb-mute">แสดง {filtered.length} รายการ</span>
      </div>

      <AdminOrderCatalogFilters
        query={query}
        onQueryChange={setQuery}
        filter={filter}
        onFilterChange={setFilter}
        categories={categoryOptions}
        activePromotions={activePromotions}
        totalProductCount={products.length}
        promoProductCount={promoProductCount}
        onAddCampaignAll={addCampaignAll}
      />

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-sb-line py-5 text-center text-xs text-sb-mute">
          ไม่พบสินค้าที่ตรงกับตัวกรอง ลองเปลี่ยนหมวดหมู่หรือล้างคำค้นหา
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
          {filtered.map((entry) => {
            const p = entry.product;
            const selectedQty = lineQtyMap.get(p.id) ?? 0;
            return (
              <button
                key={`${p.id}-${entry.promotionId ?? "base"}`}
                type="button"
                onClick={() => addProduct(p.id, entry.promotionId)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition ${
                  selectedQty > 0
                    ? "border-sb-gold/70 bg-sb-panel"
                    : "border-sb-line bg-sb-panel hover:border-sb-gold/60"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-semibold truncate">{p.name}</p>
                    {entry.isDiscounted && (
                      <span className="shrink-0 inline-flex items-center gap-0.5 rounded bg-sb-orange/20 px-1.5 py-0.5 text-[10px] font-bold text-sb-orange">
                        <Sparkles className="w-2.5 h-2.5" />
                        {entry.promotionBadge || "โปร"}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-sb-mute truncate">
                    {entry.isDiscounted ? (
                      <>
                        <span className="font-bold text-sb-orange">
                          {formatBaht(entry.displayPriceBaht)}
                        </span>{" "}
                        <span className="line-through opacity-70">
                          {formatBaht(entry.regularPriceBaht)}
                        </span>
                      </>
                    ) : (
                      formatBaht(entry.displayPriceBaht)
                    )}
                    {" · "}
                    {p.categoryName} · คงเหลือ {p.availableStock}
                  </p>
                  {entry.promotionTitle && (
                    <p className="text-[10px] text-sb-gold2 truncate">
                      {entry.promotionTitle}
                    </p>
                  )}
                </div>
                <span
                  className={`shrink-0 min-w-[28px] h-7 px-1.5 rounded-lg grid place-items-center text-[11px] font-bold ${
                    selectedQty > 0
                      ? "bg-sb-gold text-[#1a1205]"
                      : "bg-sb-panel2 text-sb-pink2"
                  }`}
                >
                  {selectedQty > 0 ? `×${selectedQty}` : <Plus className="w-3.5 h-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <AdminOrderSelectedLines
        lines={lines}
        productMap={productMap}
        promotionTitleMap={promotionTitleMap}
        onSetQty={setQty}
      />
    </div>
  );
}
