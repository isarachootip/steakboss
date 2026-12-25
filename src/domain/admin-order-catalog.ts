import { filterPublicPromotions, getPromotionStatus } from "./promotion-rules";
import type { PromotionDto, PromotionStatus } from "./promotion-types";
import type {
  AdminCatalogProductOption,
  AdminOrderCatalogFilter,
  AdminOrderCategoryInput,
  AdminOrderCategoryOption,
  AdminOrderDisplayProduct,
  AdminOrderPromotionEntry,
} from "./admin-order-catalog-types";

export * from "./admin-order-catalog-types";

export function extractOrderPickerCategories(
  products: readonly AdminCatalogProductOption[],
  categories: readonly AdminOrderCategoryInput[]
): AdminOrderCategoryOption[] {
  const counts = new Map<string, number>();
  for (const p of products) counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);

  const byId = new Map<string, AdminOrderCategoryOption>();
  for (const cat of categories) {
    const count = counts.get(cat.id) ?? 0;
    if (count > 0) byId.set(cat.id, { ...cat, count });
  }
  for (const p of products) {
    if (!byId.has(p.categoryId)) {
      byId.set(p.categoryId, {
        id: p.categoryId,
        slug: p.categorySlug,
        name: p.categoryName,
        sortOrder: Number.MAX_SAFE_INTEGER,
        count: counts.get(p.categoryId) ?? 0,
      });
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "th")
  );
}

export function buildActiveOrderPromotions(
  promotions: readonly PromotionDto[],
  products: readonly AdminCatalogProductOption[],
  now: Date = new Date()
): AdminOrderPromotionEntry[] {
  const productMap = new Map(products.map((p) => [p.id, p]));
  const result: AdminOrderPromotionEntry[] = [];

  for (const promo of filterPublicPromotions(promotions, now)) {
    const status = getPromotionStatus(promo, now);
    if (status !== "ACTIVE" && status !== "SCHEDULED") continue;

    const validItems = promo.items
      .filter((item) => {
        const prod = productMap.get(item.productId);
        return prod !== undefined && Number.isFinite(item.promoPriceBaht) && item.promoPriceBaht >= 0 && item.promoPriceBaht < prod.priceBaht;
      })
      .map((item) => ({ productId: item.productId, promoPriceBaht: item.promoPriceBaht }));

    if (validItems.length > 0) {
      result.push({ id: promo.id, title: promo.title, subtitle: promo.subtitle, badgeText: promo.badgeText, status, items: validItems });
    }
  }
  return result;
}

interface BestCampaignMatch {
  promotionId: string;
  promotionTitle: string;
  promotionBadge: string | null;
  promoPriceBaht: number;
  status: Extract<PromotionStatus, "ACTIVE" | "SCHEDULED">;
}

function buildBestCampaignMap(
  activePromotions: readonly AdminOrderPromotionEntry[]
): Map<string, BestCampaignMatch> {
  const map = new Map<string, BestCampaignMatch>();
  for (const promo of activePromotions) {
    for (const item of promo.items) {
      const prev = map.get(item.productId);
      if (!prev || item.promoPriceBaht < prev.promoPriceBaht) {
        map.set(item.productId, {
          promotionId: promo.id,
          promotionTitle: promo.title,
          promotionBadge: promo.badgeText,
          promoPriceBaht: item.promoPriceBaht,
          status: promo.status,
        });
      }
    }
  }
  return map;
}

export function countOrderPromoProducts(
  products: readonly AdminCatalogProductOption[],
  activePromotions: readonly AdminOrderPromotionEntry[]
): number {
  const ids = new Set<string>();
  for (const p of products) {
    if (p.isOnPromotion && p.activePromoPriceBaht !== null) ids.add(p.id);
  }
  for (const promo of activePromotions) {
    for (const item of promo.items) ids.add(item.productId);
  }
  return ids.size;
}

function resolveDisplayProduct(
  p: AdminCatalogProductOption,
  bestCampaign: BestCampaignMatch | undefined,
  includeScheduledCampaign: boolean
): AdminOrderDisplayProduct {
  const directPromo =
    p.isOnPromotion && p.activePromoPriceBaht !== null
      ? Math.min(p.priceBaht, p.activePromoPriceBaht)
      : null;
  const usable =
    bestCampaign && (includeScheduledCampaign || bestCampaign.status === "ACTIVE")
      ? bestCampaign
      : undefined;

  if (usable && (directPromo === null || usable.promoPriceBaht <= directPromo)) {
    return {
      product: p,
      displayPriceBaht: usable.promoPriceBaht,
      regularPriceBaht: p.priceBaht,
      isDiscounted: usable.promoPriceBaht < p.priceBaht,
      promotionId: usable.promotionId,
      promotionTitle: usable.promotionTitle,
      promotionBadge: usable.promotionBadge,
    };
  }
  return {
    product: p,
    displayPriceBaht: directPromo ?? p.priceBaht,
    regularPriceBaht: p.priceBaht,
    isDiscounted: directPromo !== null && directPromo < p.priceBaht,
    promotionId: null,
    promotionTitle: null,
    promotionBadge: null,
  };
}

export function filterOrderPickerProducts(params: {
  products: readonly AdminCatalogProductOption[];
  filter: AdminOrderCatalogFilter;
  query: string;
  activePromotions: readonly AdminOrderPromotionEntry[];
}): AdminOrderDisplayProduct[] {
  const { products, filter, query, activePromotions } = params;
  const bestCampaignMap = buildBestCampaignMap(activePromotions);
  let candidates: AdminOrderDisplayProduct[];

  if (filter.kind === "PROMO" && filter.promotionId) {
    const selected = activePromotions.find((p) => p.id === filter.promotionId);
    const productMap = new Map(products.map((p) => [p.id, p]));
    candidates = [];
    for (const item of selected?.items ?? []) {
      const prod = productMap.get(item.productId);
      if (!prod || !selected) continue;
      candidates.push({
        product: prod,
        displayPriceBaht: item.promoPriceBaht,
        regularPriceBaht: prod.priceBaht,
        isDiscounted: item.promoPriceBaht < prod.priceBaht,
        promotionId: selected.id,
        promotionTitle: selected.title,
        promotionBadge: selected.badgeText,
      });
    }
  } else if (filter.kind === "PROMO") {
    candidates = products
      .filter((p) => (p.isOnPromotion && p.activePromoPriceBaht !== null) || bestCampaignMap.has(p.id))
      .map((p) => resolveDisplayProduct(p, bestCampaignMap.get(p.id), true));
  } else {
    const base = filter.kind === "CATEGORY" ? products.filter((p) => p.categoryId === filter.categoryId) : products;
    candidates = base.map((p) => resolveDisplayProduct(p, bestCampaignMap.get(p.id), false));
  }

  const q = query.trim().toLowerCase();
  if (!q) return candidates;
  return candidates.filter((entry) =>
    [entry.product.name, entry.product.sku, entry.product.categoryName, entry.promotionTitle ?? "", entry.promotionBadge ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(q)
  );
}
