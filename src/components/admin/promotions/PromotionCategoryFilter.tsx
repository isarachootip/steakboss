"use client";

export interface PromotionCategoryOption {
  id: string;
  name: string;
  count: number;
}

export function extractProductCategories<
  T extends { categoryId: string; categoryName: string; categorySortOrder?: number },
>(products: readonly T[]): PromotionCategoryOption[] {
  const map = new Map<string, { id: string; name: string; sortOrder: number; count: number }>();
  for (const p of products) {
    const existing = map.get(p.categoryId);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(p.categoryId, {
        id: p.categoryId,
        name: p.categoryName,
        sortOrder: p.categorySortOrder ?? 0,
        count: 1,
      });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "th"))
    .map(({ id, name, count }) => ({ id, name, count }));
}

interface PromotionCategoryFilterProps {
  categories: readonly PromotionCategoryOption[];
  selectedCategoryId: string;
  totalCount: number;
  onSelectCategory: (categoryId: string) => void;
  bulkActionLabel?: string;
  onBulkAction?: () => void;
  bulkActionDisabled?: boolean;
}

export function PromotionCategoryFilter({
  categories,
  selectedCategoryId,
  totalCount,
  onSelectCategory,
  bulkActionLabel,
  onBulkAction,
  bulkActionDisabled = false,
}: PromotionCategoryFilterProps) {
  if (categories.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectCategory("ALL")}
          className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
            selectedCategoryId === "ALL"
              ? "bg-sb-gold text-[#1a1205] border-sb-gold"
              : "bg-sb-panel text-sb-mute border-sb-line hover:text-sb-ink hover:border-sb-gold/40"
          }`}
        >
          ทั้งหมด ({totalCount})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.id)}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
              selectedCategoryId === cat.id
                ? "bg-sb-gold text-[#1a1205] border-sb-gold"
                : "bg-sb-panel text-sb-mute border-sb-line hover:text-sb-ink hover:border-sb-gold/40"
            }`}
          >
            {cat.name} ({cat.count})
          </button>
        ))}
      </div>

      {bulkActionLabel && onBulkAction && (
        <button
          type="button"
          disabled={bulkActionDisabled}
          onClick={onBulkAction}
          className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-sb-gold/40 bg-sb-gold/15 text-sb-gold2 hover:bg-sb-gold/25 disabled:opacity-40 shrink-0"
        >
          {bulkActionLabel}
        </button>
      )}
    </div>
  );
}
