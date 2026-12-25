import { roundBaht } from "@/domain/money";
import {
  DEFAULT_RETAIL_TIER10_DISCOUNT_PCT,
  DEFAULT_WHOLESALE_DISCOUNT_PCT,
} from "@/domain/pricing";
import type { AddCartItemInput } from "@/lib/cart-sync";

export interface QuickAddCatalogProduct {
  id: string;
  slug: string;
  name: string;
  priceBaht: number;
  activePromoPriceBaht: number | null;
  isOnPromotion: boolean;
  wholesalePriceBaht: number;
  bulkPriceBaht: number | null;
  bulkMinQty: number;
  packSize: number;
  weightGrams: number;
  platedImgUrl: string;
  availableStock: number;
  isNew: boolean;
  tag: string;
  sortOrder: number;
}

export interface QuickAddPricingOptions {
  qualifiesWholesale: boolean;
  qualifiesRetail10?: boolean;
}

export interface QuickAddDisplayItem {
  product: QuickAddCatalogProduct;
  displayPriceBaht: number;
  originalPriceBaht: number;
  badgeLabel: string | null;
}

export function shouldNavigateToMenuOnContinueShopping(
  pathname: string | null
): boolean {
  if (!pathname) return true;
  if (pathname === "/" || pathname === "/promotions" || pathname.startsWith("/promotions/")) {
    return false;
  }
  return true;
}

export function resolveQuickAddDisplayPrice(
  product: QuickAddCatalogProduct,
  opts: QuickAddPricingOptions
): number {
  const retailUnit = roundBaht(product.priceBaht);
  let best = retailUnit;

  if (!opts.qualifiesWholesale && opts.qualifiesRetail10) {
    const tier10 = roundBaht(
      retailUnit * (1 - DEFAULT_RETAIL_TIER10_DISCOUNT_PCT / 100)
    );
    if (tier10 < best) best = tier10;
  }

  if (
    product.isOnPromotion &&
    product.activePromoPriceBaht !== null &&
    product.activePromoPriceBaht >= 0 &&
    product.activePromoPriceBaht < best
  ) {
    best = roundBaht(product.activePromoPriceBaht);
  }

  if (opts.qualifiesWholesale) {
    const wholesaleUnit =
      product.wholesalePriceBaht > 0
        ? roundBaht(product.wholesalePriceBaht)
        : roundBaht(retailUnit * (1 - DEFAULT_WHOLESALE_DISCOUNT_PCT / 100));
    if (wholesaleUnit > 0 && wholesaleUnit < best) {
      best = wholesaleUnit;
    }
  }

  return best;
}

function getRecommendationRank(product: QuickAddCatalogProduct): number {
  if (product.isOnPromotion) return 0;
  if (product.isNew || product.tag.trim().length > 0) return 1;
  return 2;
}

function getBadgeLabel(product: QuickAddCatalogProduct): string | null {
  if (product.isOnPromotion) return "โปรพิเศษ";
  const trimmedTag = product.tag.trim();
  if (trimmedTag.length > 0) return trimmedTag;
  if (product.isNew) return "ใหม่";
  return null;
}

export function selectCartQuickAddProducts(
  catalog: readonly QuickAddCatalogProduct[],
  cartProductIds: ReadonlySet<string>,
  opts: QuickAddPricingOptions & { limit?: number }
): QuickAddDisplayItem[] {
  const limit = Math.max(0, opts.limit ?? 6);
  if (limit === 0) return [];

  const eligible = catalog.filter(
    (p) => p.availableStock > 0 && !cartProductIds.has(p.id)
  );

  eligible.sort((a, b) => {
    const rankDiff = getRecommendationRank(a) - getRecommendationRank(b);
    if (rankDiff !== 0) return rankDiff;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.id.localeCompare(b.id);
  });

  return eligible.slice(0, limit).map((product) => ({
    product,
    displayPriceBaht: resolveQuickAddDisplayPrice(product, opts),
    originalPriceBaht: roundBaht(product.priceBaht),
    badgeLabel: getBadgeLabel(product),
  }));
}

export function toQuickAddCartInput(
  product: QuickAddCatalogProduct
): AddCartItemInput {
  return {
    productId: product.id,
    slug: product.slug,
    name: product.name,
    priceBaht: product.priceBaht,
    promoPriceBaht: product.isOnPromotion ? product.activePromoPriceBaht : null,
    wholesalePriceBaht: product.wholesalePriceBaht,
    bulkPriceBaht: product.bulkPriceBaht,
    bulkMinQty: product.bulkMinQty,
    packSize: product.packSize,
    weightGrams: product.weightGrams,
    imgUrl: product.platedImgUrl,
  };
}
