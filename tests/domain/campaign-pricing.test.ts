import { describe, expect, it } from "vitest";
import {
  appendPromotionIdToActionUrl,
  buildCampaignProductHref,
  resolveCampaignProductPricing,
  resolveProductPromoPricing,
} from "@/domain/campaign-pricing";
import { evaluateCartPricing } from "@/domain/pricing";

describe("campaign-pricing & best-price-wins cart pricing", () => {
  const now = new Date("2026-12-18T12:00:00.000Z");

  it("resolves active product promo price and ignores expired or non-discounted prices", () => {
    const active = resolveProductPromoPricing(
      {
        priceBaht: 69,
        promotionPriceBaht: 49,
        promotionStart: "2026-12-01T00:00:00Z",
        promotionEnd: "2026-12-31T23:59:59Z",
      },
      now
    );
    expect(active.isOnPromotion).toBe(true);
    expect(active.effectivePriceBaht).toBe(49);

    const expired = resolveProductPromoPricing(
      {
        priceBaht: 69,
        promotionPriceBaht: 49,
        promotionStart: "2026-12-01T00:00:00Z",
        promotionEnd: "2026-12-10T23:59:59Z",
      },
      now
    );
    expect(expired.isOnPromotion).toBe(false);
    expect(expired.effectivePriceBaht).toBe(69);

    const higher = resolveProductPromoPricing(
      { priceBaht: 69, promotionPriceBaht: 75 },
      now
    );
    expect(higher.isOnPromotion).toBe(false);
  });

  it("supports SCHEDULED pre-order campaign pricing and rejects EXPIRED/ARCHIVED campaigns", () => {
    const product = { id: "prod-1", priceBaht: 79, promotionPriceBaht: null };
    const scheduledCampaign = {
      id: "camp-1",
      title: "โปรปีใหม่สั่งล่วงหน้า",
      isActive: true,
      archivedAt: null,
      startDate: "2026-12-25T00:00:00Z",
      endDate: "2027-01-05T23:59:59Z",
      items: [{ productId: "prod-1", promoPriceBaht: 55 }],
    };

    const resolved = resolveCampaignProductPricing(product, scheduledCampaign, now);
    expect(resolved.isOnPromotion).toBe(true);
    expect(resolved.effectivePriceBaht).toBe(55);
    expect(resolved.appliedPromotion?.status).toBe("SCHEDULED");

    const expired = resolveCampaignProductPricing(
      product,
      { ...scheduledCampaign, endDate: "2026-12-10T00:00:00Z", startDate: null },
      now
    );
    expect(expired.isOnPromotion).toBe(false);
    expect(expired.appliedPromotion).toBeNull();
  });

  it("applies Best-Price-Wins between retail, promo, wholesale, and bulk in evaluateCartPricing", () => {
    const promoWins = evaluateCartPricing(
      [
        {
          productId: "p1",
          quantity: 2,
          priceBaht: 79,
          promoPriceBaht: 45,
          wholesalePriceBaht: 58,
          bulkPriceBaht: 50,
          bulkMinQty: 10,
        },
      ],
      { isWholesaleRole: true, wholesaleMinPacks: 10 }
    );
    expect(promoWins.lines[0]?.appliedTier).toBe("PROMO");
    expect(promoWins.lines[0]?.unitPriceBaht).toBe(45);
    expect(promoWins.subtotalBaht).toBe(90);

    const wholesaleWins = evaluateCartPricing(
      [
        {
          productId: "p1",
          quantity: 10,
          priceBaht: 79,
          promoPriceBaht: 65,
          wholesalePriceBaht: 55,
          bulkPriceBaht: null,
          bulkMinQty: 0,
        },
      ],
      { isWholesaleRole: true, wholesaleMinPacks: 10 }
    );
    expect(wholesaleWins.lines[0]?.appliedTier).toBe("WHOLESALE");
    expect(wholesaleWins.lines[0]?.unitPriceBaht).toBe(55);

    const promoBeatsRetail10 = evaluateCartPricing(
      [
        {
          productId: "p1",
          quantity: 10,
          priceBaht: 79,
          promoPriceBaht: 65,
          wholesalePriceBaht: 55,
          bulkPriceBaht: null,
          bulkMinQty: 0,
        },
      ],
      { isWholesaleRole: false, wholesaleMinPacks: 10 }
    );
    expect(promoBeatsRetail10.lines[0]?.appliedTier).toBe("PROMO");
    expect(promoBeatsRetail10.lines[0]?.unitPriceBaht).toBe(65);
  });

  it("builds campaign product URLs using slug and preserves existing params", () => {
    expect(buildCampaignProductHref("kurobuta-pork", "camp-1")).toBe(
      "/products/kurobuta-pork?promotionId=camp-1"
    );
    expect(appendPromotionIdToActionUrl("/products/kurobuta-pork", "camp-1")).toBe(
      "/products/kurobuta-pork?promotionId=camp-1"
    );
    expect(appendPromotionIdToActionUrl("https://example.com/x", "camp-1")).toBe(
      "https://example.com/x"
    );
  });
});
