"use client";

import { Clock, PlusCircle, Search, Sparkles, X } from "lucide-react";
import type {
  AdminOrderCatalogFilter,
  AdminOrderCategoryOption,
  AdminOrderPromotionEntry,
} from "@/domain/admin-order-catalog";

interface AdminOrderCatalogFiltersProps {
  query: string;
  onQueryChange: (next: string) => void;
  filter: AdminOrderCatalogFilter;
  onFilterChange: (next: AdminOrderCatalogFilter) => void;
  categories: readonly AdminOrderCategoryOption[];
  activePromotions: readonly AdminOrderPromotionEntry[];
  totalProductCount: number;
  promoProductCount: number;
  onAddCampaignAll: (campaign: AdminOrderPromotionEntry) => void;
}

export function AdminOrderCatalogFilters({
  query,
  onQueryChange,
  filter,
  onFilterChange,
  categories,
  activePromotions,
  totalProductCount,
  promoProductCount,
  onAddCampaignAll,
}: AdminOrderCatalogFiltersProps) {
  const selectedCampaign =
    filter.kind === "PROMO" && filter.promotionId
      ? activePromotions.find((p) => p.id === filter.promotionId) ?? null
      : null;

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="w-4 h-4 text-sb-mute absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="ค้นหาชื่อสินค้า / SKU / หมวดหมู่ / โปรโมชัน..."
          className="sb-input min-h-[38px] pl-9 pr-8 text-xs"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label="ล้างคำค้นหา"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sb-mute hover:text-sb-ink"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onFilterChange({ kind: "ALL" })}
          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
            filter.kind === "ALL"
              ? "bg-sb-gold text-[#1a1205] border-sb-gold"
              : "bg-sb-panel text-sb-mute border-sb-line hover:text-sb-ink hover:border-sb-gold/40"
          }`}
        >
          ทั้งหมด ({totalProductCount})
        </button>

        <button
          type="button"
          onClick={() => onFilterChange({ kind: "PROMO", promotionId: null })}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
            filter.kind === "PROMO"
              ? "bg-sb-orange text-[#1a1205] border-sb-orange"
              : "bg-sb-orange/10 text-sb-orange border-sb-orange/40 hover:bg-sb-orange/20"
          }`}
        >
          <Sparkles className="w-3 h-3" />
          โปรโมชัน ({promoProductCount})
        </button>

        {categories.map((cat) => {
          const isActive = filter.kind === "CATEGORY" && filter.categoryId === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onFilterChange({ kind: "CATEGORY", categoryId: cat.id })}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                isActive
                  ? "bg-sb-gold text-[#1a1205] border-sb-gold"
                  : "bg-sb-panel text-sb-mute border-sb-line hover:text-sb-ink hover:border-sb-gold/40"
              }`}
            >
              {cat.name} ({cat.count})
            </button>
          );
        })}
      </div>

      {filter.kind === "PROMO" && activePromotions.length > 0 && (
        <div className="rounded-xl border border-sb-orange/30 bg-sb-orange/5 p-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onFilterChange({ kind: "PROMO", promotionId: null })}
              className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition ${
                filter.promotionId === null
                  ? "bg-sb-orange text-[#1a1205] border-sb-orange"
                  : "bg-sb-panel text-sb-mute border-sb-line hover:text-sb-ink"
              }`}
            >
              สินค้าโปรทั้งหมด ({promoProductCount})
            </button>
            {activePromotions.map((promo) => {
              const isSelected = filter.promotionId === promo.id;
              return (
                <button
                  key={promo.id}
                  type="button"
                  onClick={() => onFilterChange({ kind: "PROMO", promotionId: promo.id })}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition ${
                    isSelected
                      ? "bg-sb-gold text-[#1a1205] border-sb-gold"
                      : "bg-sb-panel text-sb-ink border-sb-line hover:border-sb-orange/60"
                  }`}
                >
                  {promo.status === "SCHEDULED" && <Clock className="w-3 h-3 shrink-0" />}
                  {promo.badgeText && (
                    <span className="text-[10px] opacity-80">[{promo.badgeText}]</span>
                  )}
                  <span className="truncate max-w-[180px]">{promo.title}</span>
                  <span className="opacity-75">({promo.items.length})</span>
                </button>
              );
            })}
          </div>

          {selectedCampaign && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-sb-orange/20 text-[11px]">
              <span className="text-sb-mute truncate">
                {selectedCampaign.subtitle || selectedCampaign.title}
                {selectedCampaign.status === "SCHEDULED" ? " · สั่งล่วงหน้า" : ""}
              </span>
              <button
                type="button"
                onClick={() => onAddCampaignAll(selectedCampaign)}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sb-orange/20 hover:bg-sb-orange/30 text-sb-orange font-semibold border border-sb-orange/40 transition"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                เพิ่มทั้งโปร ({selectedCampaign.items.length} รายการ)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
