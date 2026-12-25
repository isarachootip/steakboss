import type { PromotionStatus } from "./promotion-types";

export interface AdminOrderCategoryInput {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface AdminOrderCategoryOption extends AdminOrderCategoryInput {
  count: number;
}

export interface AdminCatalogProductOption {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  priceBaht: number;
  activePromoPriceBaht: number | null;
  isOnPromotion: boolean;
  wholesalePriceBaht: number;
  availableStock: number;
}

export interface AdminOrderDraftLine {
  productId: string;
  quantity: number;
  promotionId?: string;
}

export interface AdminOrderPromotionEntry {
  id: string;
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  status: Extract<PromotionStatus, "ACTIVE" | "SCHEDULED">;
  items: Array<{ productId: string; promoPriceBaht: number }>;
}

export type AdminOrderCatalogFilter =
  | { kind: "ALL" }
  | { kind: "PROMO"; promotionId: string | null }
  | { kind: "CATEGORY"; categoryId: string };

export interface AdminOrderDisplayProduct {
  product: AdminCatalogProductOption;
  displayPriceBaht: number;
  regularPriceBaht: number;
  isDiscounted: boolean;
  promotionId: string | null;
  promotionTitle: string | null;
  promotionBadge: string | null;
}

export function upsertAdminOrderLine(
  lines: readonly AdminOrderDraftLine[],
  productId: string,
  promotionId?: string | null
): AdminOrderDraftLine[] {
  const normalizedPromo = promotionId?.trim() || undefined;
  const idx = lines.findIndex((l) => l.productId === productId);
  if (idx >= 0) {
    return lines.map((l, i) =>
      i === idx
        ? {
            ...l,
            quantity: Math.min(100, l.quantity + 1),
            ...(normalizedPromo ? { promotionId: normalizedPromo } : {}),
          }
        : l
    );
  }
  return [
    ...lines,
    {
      productId,
      quantity: 1,
      ...(normalizedPromo ? { promotionId: normalizedPromo } : {}),
    },
  ];
}

export function addPromotionCampaignLines(
  lines: readonly AdminOrderDraftLine[],
  campaign: AdminOrderPromotionEntry
): AdminOrderDraftLine[] {
  return campaign.items.reduce<AdminOrderDraftLine[]>(
    (acc, item) => upsertAdminOrderLine(acc, item.productId, campaign.id),
    [...lines]
  );
}
