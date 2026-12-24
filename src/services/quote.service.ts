import { db } from "@/lib/db";
import {
  computeStockShortages,
  expandStockDeductions,
} from "@/domain/inventory";
import {
  evaluateCartPricing,
  evaluateCoupon,
  type CouponType,
} from "@/domain/pricing";
import { resolveCampaignProductPricing } from "@/domain/campaign-pricing";
import { calculateShippingQuote } from "@/domain/shipping";
import { getStoreSettings } from "./settings.service";
import type { z } from "zod";
import type { quoteRequestSchema } from "@/schemas/order.schema";

export async function loadProductsForCart(productIds: string[]) {
  return db.product.findMany({
    where: { id: { in: productIds }, isActive: true },
    include: {
      bundleComponents: {
        include: {
          child: {
            select: {
              id: true,
              name: true,
              priceBaht: true,
              stockQty: true,
              isActive: true,
            },
          },
        },
      },
    },
  });
}

export async function quoteCart(
  input: z.infer<typeof quoteRequestSchema>,
  options?: { isWholesaleRole?: boolean }
) {
  const promoIds = [
    ...new Set(
      input.items
        .map((i) => i.promotionId?.trim())
        .filter((id): id is string => Boolean(id))
    ),
  ];

  const [products, settings, campaigns] = await Promise.all([
    loadProductsForCart(input.items.map((i) => i.productId)),
    getStoreSettings(),
    promoIds.length > 0
      ? db.promotion.findMany({
          where: { id: { in: promoIds } },
          include: { items: { select: { productId: true, promoPriceBaht: true } } },
        })
      : Promise.resolve([]),
  ]);
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const campaignMap = new Map(campaigns.map((c) => [c.id, c]));

  const pricingInputs = input.items.map((line) => {
    const product = prodMap.get(line.productId);
    if (!product) throw new Error("มีสินค้าบางรายการไม่พร้อมจำหน่าย");
    if (
      product.isBundle &&
      product.bundleComponents.some((b) => !b.child.isActive)
    ) {
      throw new Error(`สินค้า "${product.name}" ปิดการขายชั่วคราว`);
    }
    const campaign = line.promotionId ? campaignMap.get(line.promotionId) : null;
    const promoPricing = resolveCampaignProductPricing(product, campaign);
    return {
      productId: product.id,
      quantity: line.quantity,
      priceBaht: product.priceBaht,
      promoPriceBaht: promoPricing.promoPriceBaht,
      wholesalePriceBaht: product.wholesalePriceBaht,
      bulkPriceBaht: product.bulkPriceBaht,
      bulkMinQty: product.bulkMinQty,
    };
  });

  const cartPricing = evaluateCartPricing(pricingInputs, {
    isWholesaleRole: Boolean(options?.isWholesaleRole),
    wholesaleMinPacks: settings.wholesaleMinPacks,
    retailTier10MinQty: settings.retailTier10MinQty,
    retailTier10DiscountPct: settings.retailTier10DiscountPct,
  });

  const resolvedLines = cartPricing.lines.map((priced) => {
    const product = prodMap.get(priced.productId)!;
    return {
      product,
      quantity: priced.quantity,
      unitPriceBaht: priced.unitPriceBaht,
      retailUnitBaht: priced.retailUnitBaht,
      lineTotal: priced.lineTotalBaht,
      appliedTier: priced.appliedTier,
    };
  });

  let couponResult: {
    valid: boolean;
    discountBaht: number;
    freeShipping: boolean;
    reason?: string;
    code?: string;
  } = { valid: false, discountBaht: 0, freeShipping: false };

  if (input.couponCode.trim()) {
    const code = input.couponCode.trim().toUpperCase();
    const coupon = await db.coupon.findUnique({ where: { code } });
    const evaluated = evaluateCoupon(
      coupon ? { ...coupon, type: coupon.type as CouponType } : null,
      cartPricing.subtotalBaht
    );
    couponResult = { ...evaluated, code: evaluated.valid ? code : undefined };
  }

  const shipping = calculateShippingQuote({
    subtotalBaht: cartPricing.subtotalBaht,
    discountBaht: couponResult.discountBaht,
    freeShippingByCoupon: couponResult.freeShipping,
    deliveryMethod: input.deliveryMethod,
    postalCode: input.postalCode,
    paymentMethod: input.paymentMethod,
    rates: settings,
  });

  const stockMap = new Map<string, number>();
  for (const l of resolvedLines) {
    stockMap.set(l.product.id, l.product.stockQty);
    for (const b of l.product.bundleComponents) {
      stockMap.set(b.childProductId, b.child.stockQty);
    }
  }
  const expanded = expandStockDeductions(
    resolvedLines.map((l) => ({
      quantity: l.quantity,
      product: {
        id: l.product.id,
        isBundle: l.product.isBundle,
        isActive: l.product.isActive,
        stockQty: l.product.stockQty,
        components: l.product.bundleComponents.map((b) => ({
          childProductId: b.childProductId,
          quantity: b.quantity,
          childStockQty: b.child.stockQty,
          childPriceBaht: b.child.priceBaht,
          childIsActive: b.child.isActive,
        })),
      },
    }))
  );
  const shortages = computeStockShortages(expanded, stockMap);
  const shortageSkuIds = new Set(shortages.map((s) => s.productId));
  const backorderProductIds = resolvedLines
    .filter((l) =>
      l.product.isBundle
        ? l.product.bundleComponents.some((b) => shortageSkuIds.has(b.childProductId))
        : shortageSkuIds.has(l.product.id)
    )
    .map((l) => l.product.id);

  return {
    resolvedLines,
    hasBackorder: shortages.length > 0,
    backorderProductIds,
    pricingTier: cartPricing.pricingTier,
    qualifiesWholesale: cartPricing.qualifiesWholesale,
    qualifiesRetail10: cartPricing.qualifiesRetail10,
    totalPacks: cartPricing.totalPacks,
    packsToWholesale: cartPricing.packsToWholesale,
    packsToTier10: cartPricing.packsToTier10,
    retailSubtotalBaht: cartPricing.retailSubtotalBaht,
    tierSavingsBaht: cartPricing.tierSavingsBaht,
    subtotalBaht: cartPricing.subtotalBaht,
    discountBaht: couponResult.discountBaht,
    couponApplied: couponResult.valid ? couponResult.code ?? null : null,
    couponError:
      input.couponCode.trim() && !couponResult.valid
        ? couponResult.reason
        : undefined,
    ...shipping,
    settings,
  };
}
