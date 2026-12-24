import { fromSatang, multiplyBaht, roundBaht, toSatang } from "./money";

export {
  calculateGrossMargin,
  evaluateCoupon,
  type CouponEvaluation,
  type CouponRecord,
  type CouponType,
  type MarginResult,
} from "./pricing-coupon";

export type PricingTier = "RETAIL" | "RETAIL_10" | "PROMO" | "WHOLESALE" | "BULK";

export interface CartPriceLineInput {
  productId: string;
  quantity: number;
  priceBaht: number;
  promoPriceBaht?: number | null;
  wholesalePriceBaht: number;
  bulkPriceBaht: number | null;
  bulkMinQty: number;
}

export interface CartPricingContext {
  isWholesaleRole: boolean;
  wholesaleMinPacks: number;
  retailTier10MinQty?: number;
  retailTier10DiscountPct?: number;
}

export interface ResolvedCartPriceLine {
  productId: string;
  quantity: number;
  retailUnitBaht: number;
  unitPriceBaht: number;
  lineTotalBaht: number;
  retailLineTotalBaht: number;
  appliedTier: PricingTier;
}

export interface CartPricingEvaluation {
  pricingTier: PricingTier;
  qualifiesWholesale: boolean;
  qualifiesRetail10: boolean;
  totalPacks: number;
  packsToWholesale: number;
  packsToTier10: number;
  subtotalBaht: number;
  retailSubtotalBaht: number;
  tierSavingsBaht: number;
  lines: ResolvedCartPriceLine[];
}

export const DEFAULT_RETAIL_TIER10_MIN_QTY = 10;
export const DEFAULT_RETAIL_TIER10_DISCOUNT_PCT = 10;
export const DEFAULT_WHOLESALE_DISCOUNT_PCT = 20;

export function evaluateCartPricing(
  items: CartPriceLineInput[],
  ctx: CartPricingContext
): CartPricingEvaluation {
  const totalPacks = items.reduce((sum, i) => sum + Math.max(0, i.quantity), 0);
  const tier10Min = Math.max(
    0,
    ctx.retailTier10MinQty ?? ctx.wholesaleMinPacks ?? DEFAULT_RETAIL_TIER10_MIN_QTY
  );
  const tier10DiscountPct = Math.min(
    90,
    Math.max(0, ctx.retailTier10DiscountPct ?? DEFAULT_RETAIL_TIER10_DISCOUNT_PCT)
  );

  const qualifiesWholesale = ctx.isWholesaleRole;
  const qualifiesRetail10 = !qualifiesWholesale && tier10Min > 0 && totalPacks >= tier10Min;
  const packsToTier10 =
    qualifiesWholesale || qualifiesRetail10
      ? 0
      : tier10Min > 0
        ? Math.max(0, tier10Min - totalPacks)
        : 0;

  let subtotalSatang = 0;
  let retailSubtotalSatang = 0;
  let hasBulkLine = false;
  let hasWholesaleLine = false;
  let hasRetail10Line = false;
  let hasPromoLine = false;

  const lines: ResolvedCartPriceLine[] = items.map((item) => {
    const qty = Math.max(0, item.quantity);
    const retailUnit = roundBaht(item.priceBaht);
    let bestUnit = retailUnit;
    let appliedTier: PricingTier = "RETAIL";

    if (qualifiesRetail10 && tier10DiscountPct > 0) {
      const tier10Unit = roundBaht(retailUnit * (1 - tier10DiscountPct / 100));
      if (tier10Unit < bestUnit) {
        bestUnit = tier10Unit;
        appliedTier = "RETAIL_10";
      }
    }
    if (
      item.promoPriceBaht !== undefined &&
      item.promoPriceBaht !== null &&
      item.promoPriceBaht >= 0 &&
      item.promoPriceBaht < bestUnit
    ) {
      bestUnit = roundBaht(item.promoPriceBaht);
      appliedTier = "PROMO";
    }
    if (qualifiesWholesale) {
      const wholesaleUnit =
        item.wholesalePriceBaht > 0
          ? roundBaht(item.wholesalePriceBaht)
          : roundBaht(retailUnit * (1 - DEFAULT_WHOLESALE_DISCOUNT_PCT / 100));
      if (wholesaleUnit > 0 && wholesaleUnit < bestUnit) {
        bestUnit = wholesaleUnit;
        appliedTier = "WHOLESALE";
      }
    }
    if (
      item.bulkPriceBaht !== null &&
      item.bulkPriceBaht > 0 &&
      item.bulkMinQty > 0 &&
      qty >= item.bulkMinQty &&
      item.bulkPriceBaht <= bestUnit
    ) {
      bestUnit = roundBaht(item.bulkPriceBaht);
      appliedTier = "BULK";
    }

    if (appliedTier === "BULK") hasBulkLine = true;
    if (appliedTier === "WHOLESALE") hasWholesaleLine = true;
    if (appliedTier === "RETAIL_10") hasRetail10Line = true;
    if (appliedTier === "PROMO") hasPromoLine = true;

    const lineTotalBaht = multiplyBaht(bestUnit, qty);
    const retailLineTotalBaht = multiplyBaht(retailUnit, qty);
    subtotalSatang += toSatang(lineTotalBaht);
    retailSubtotalSatang += toSatang(retailLineTotalBaht);

    return {
      productId: item.productId,
      quantity: qty,
      retailUnitBaht: retailUnit,
      unitPriceBaht: bestUnit,
      lineTotalBaht,
      retailLineTotalBaht,
      appliedTier,
    };
  });

  const pricingTier: PricingTier =
    qualifiesWholesale || hasWholesaleLine
      ? "WHOLESALE"
      : hasBulkLine
        ? "BULK"
        : hasRetail10Line
          ? "RETAIL_10"
          : hasPromoLine
            ? "PROMO"
            : "RETAIL";

  return {
    pricingTier,
    qualifiesWholesale,
    qualifiesRetail10,
    totalPacks,
    packsToWholesale: packsToTier10,
    packsToTier10,
    subtotalBaht: fromSatang(subtotalSatang),
    retailSubtotalBaht: fromSatang(retailSubtotalSatang),
    tierSavingsBaht: fromSatang(Math.max(0, retailSubtotalSatang - subtotalSatang)),
    lines,
  };
}
