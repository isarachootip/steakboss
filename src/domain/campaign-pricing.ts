import { roundBaht } from "./money";
import { getPromotionStatus } from "./promotion-rules";
import type { PromotionStatus } from "./promotion-types";

export type DateLike = Date | string | null | undefined;

export interface ProductPromoPriceInput {
  priceBaht: number;
  promotionPriceBaht?: number | null;
  promotionStart?: DateLike;
  promotionEnd?: DateLike;
}

export interface ResolvedProductPromoPricing {
  regularPriceBaht: number;
  effectivePriceBaht: number;
  promoPriceBaht: number | null;
  isOnPromotion: boolean;
}

export interface CampaignPricingItem {
  productId: string;
  promoPriceBaht: number;
}

export interface CampaignPricingContext {
  id: string;
  title: string;
  isActive: boolean;
  archivedAt?: DateLike;
  startDate: DateLike;
  endDate: DateLike;
  items: readonly CampaignPricingItem[];
}

export interface AppliedPromotionSummary {
  id: string;
  title: string;
  status: Extract<PromotionStatus, "ACTIVE" | "SCHEDULED">;
  startDate: string | null;
  endDate: string | null;
}

export interface ResolvedCampaignProductPricing
  extends ResolvedProductPromoPricing {
  appliedPromotion: AppliedPromotionSummary | null;
}

function toTimestamp(value: DateLike): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

function toIsoOrNull(value: DateLike): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function resolveProductPromoPricing(
  product: ProductPromoPriceInput,
  now: Date = new Date()
): ResolvedProductPromoPricing {
  const regularPriceBaht = roundBaht(product.priceBaht);
  const rawPromo = product.promotionPriceBaht;

  if (
    rawPromo === null ||
    rawPromo === undefined ||
    !Number.isFinite(rawPromo) ||
    rawPromo < 0 ||
    rawPromo >= regularPriceBaht
  ) {
    return {
      regularPriceBaht,
      effectivePriceBaht: regularPriceBaht,
      promoPriceBaht: null,
      isOnPromotion: false,
    };
  }

  const nowMs = now.getTime();
  const startMs = toTimestamp(product.promotionStart);
  const endMs = toTimestamp(product.promotionEnd);

  if ((startMs !== null && nowMs < startMs) || (endMs !== null && nowMs > endMs)) {
    return {
      regularPriceBaht,
      effectivePriceBaht: regularPriceBaht,
      promoPriceBaht: null,
      isOnPromotion: false,
    };
  }

  const promoPriceBaht = roundBaht(rawPromo);
  return {
    regularPriceBaht,
    effectivePriceBaht: promoPriceBaht,
    promoPriceBaht,
    isOnPromotion: true,
  };
}

/**
 * Resolves product promo pricing when opened or ordered from a Promotion campaign.
 * Allows both ACTIVE and SCHEDULED (pre-order) campaigns that include the product,
 * while strictly rejecting INACTIVE/EXPIRED/ARCHIVED campaigns or non-discounted prices.
 */
export function resolveCampaignProductPricing(
  product: ProductPromoPriceInput & { id: string },
  campaign: CampaignPricingContext | null | undefined,
  now: Date = new Date()
): ResolvedCampaignProductPricing {
  const regularPriceBaht = roundBaht(product.priceBaht);

  if (campaign) {
    const status = getPromotionStatus(
      {
        isActive: campaign.isActive,
        archivedAt: campaign.archivedAt ?? null,
        startDate: campaign.startDate ?? null,
        endDate: campaign.endDate ?? null,
      },
      now
    );

    if (status === "ACTIVE" || status === "SCHEDULED") {
      const matched = campaign.items.find((item) => item.productId === product.id);
      const campaignPrice = matched ? roundBaht(matched.promoPriceBaht) : null;

      if (
        campaignPrice !== null &&
        Number.isFinite(campaignPrice) &&
        campaignPrice >= 0 &&
        campaignPrice < regularPriceBaht
      ) {
        return {
          regularPriceBaht,
          effectivePriceBaht: campaignPrice,
          promoPriceBaht: campaignPrice,
          isOnPromotion: true,
          appliedPromotion: {
            id: campaign.id,
            title: campaign.title,
            status,
            startDate: toIsoOrNull(campaign.startDate),
            endDate: toIsoOrNull(campaign.endDate),
          },
        };
      }
    }
  }

  return {
    ...resolveProductPromoPricing(product, now),
    appliedPromotion: null,
  };
}

export function buildCampaignProductHref(
  productSlug: string,
  promotionId: string
): string {
  return `/products/${encodeURIComponent(productSlug)}?promotionId=${encodeURIComponent(promotionId)}`;
}

export function appendPromotionIdToActionUrl(
  actionUrl: string,
  promotionId: string
): string {
  const trimmed = actionUrl.trim();
  if (!trimmed || /^https?:\/\//i.test(trimmed)) return trimmed;
  if (!/^\/products\/[^/?#]+/i.test(trimmed)) return trimmed;
  if (/[?&]promotionId=/i.test(trimmed)) return trimmed;

  const separator = trimmed.includes("?") ? "&" : "?";
  return `${trimmed}${separator}promotionId=${encodeURIComponent(promotionId)}`;
}
