import { describe, expect, it } from "vitest";
import {
  calculateGrossMargin,
  evaluateCartPricing,
  evaluateCoupon,
} from "@/domain/pricing";
import { multiplyBaht, roundBaht } from "@/domain/money";

describe("money & 3-tier pricing domain (Retail / Retail 10+ -10% / Wholesale -20%)", () => {
  const fixedCoupon = {
    code: "BOSS50",
    type: "FIXED" as const,
    value: 50,
    minSubtotal: 300,
    maxUses: 100,
    usedCount: 5,
    expiresAt: new Date("2028-01-01T00:00:00Z"),
    isActive: true,
  };

  it("handles satang decimal arithmetic without floating-point drift", () => {
    expect(multiplyBaht(56.25, 3)).toBe(168.75);
    expect(multiplyBaht(112.5, 10)).toBe(1125);
    expect(roundBaht(0.1 + 0.2)).toBe(0.3);
  });

  it("applies full retail price (125) for retail cart under 10 pieces", () => {
    const res = evaluateCartPricing(
      [
        {
          productId: "p1",
          quantity: 3,
          priceBaht: 125,
          wholesalePriceBaht: 100,
          bulkPriceBaht: null,
          bulkMinQty: 0,
        },
      ],
      { isWholesaleRole: false, wholesaleMinPacks: 10 }
    );
    expect(res.pricingTier).toBe("RETAIL");
    expect(res.qualifiesRetail10).toBe(false);
    expect(res.qualifiesWholesale).toBe(false);
    expect(res.subtotalBaht).toBe(375);
    expect(res.tierSavingsBaht).toBe(0);
    expect(res.packsToTier10).toBe(7);
  });

  it("applies RETAIL_10 (-10% = 112.5) when non-wholesale cart reaches 10+ mixed pieces", () => {
    const res = evaluateCartPricing(
      [
        {
          productId: "p1",
          quantity: 6,
          priceBaht: 125,
          wholesalePriceBaht: 100,
          bulkPriceBaht: null,
          bulkMinQty: 0,
        },
        {
          productId: "p2",
          quantity: 4,
          priceBaht: 125,
          wholesalePriceBaht: 100,
          bulkPriceBaht: null,
          bulkMinQty: 0,
        },
      ],
      {
        isWholesaleRole: false,
        wholesaleMinPacks: 10,
        retailTier10MinQty: 10,
        retailTier10DiscountPct: 10,
      }
    );
    expect(res.pricingTier).toBe("RETAIL_10");
    expect(res.qualifiesRetail10).toBe(true);
    expect(res.qualifiesWholesale).toBe(false);
    expect(res.lines[0]?.unitPriceBaht).toBe(112.5);
    expect(res.lines[0]?.appliedTier).toBe("RETAIL_10");
    expect(res.subtotalBaht).toBe(1125);
    expect(res.retailSubtotalBaht).toBe(1250);
    expect(res.tierSavingsBaht).toBe(125);
    expect(res.packsToTier10).toBe(0);
  });

  it("applies WHOLESALE (-20% = 100) for DC-approved wholesale accounts even under 10 pieces", () => {
    const res = evaluateCartPricing(
      [
        {
          productId: "p1",
          quantity: 2,
          priceBaht: 125,
          wholesalePriceBaht: 0, // falls back to 20% off retail = 100
          bulkPriceBaht: null,
          bulkMinQty: 0,
        },
        {
          productId: "tbone-pm",
          quantity: 5,
          priceBaht: 325,
          wholesalePriceBaht: 260,
          bulkPriceBaht: 235,
          bulkMinQty: 5,
        },
      ],
      { isWholesaleRole: true, wholesaleMinPacks: 10 }
    );
    expect(res.pricingTier).toBe("WHOLESALE");
    expect(res.qualifiesWholesale).toBe(true);
    expect(res.lines[0]?.appliedTier).toBe("WHOLESALE");
    expect(res.lines[0]?.unitPriceBaht).toBe(100);
    expect(res.lines[1]?.appliedTier).toBe("BULK");
    expect(res.lines[1]?.unitPriceBaht).toBe(235);
    expect(res.subtotalBaht).toBe(2 * 100 + 5 * 235);
  });

  it("evaluates coupons and gross margins cleanly with decimals", () => {
    const res = evaluateCoupon(fixedCoupon, 356.25, new Date("2026-11-21T00:00:00Z"));
    expect(res.valid).toBe(true);
    expect(res.discountBaht).toBe(50);

    const m = calculateGrossMargin(1000, 580);
    expect(m.grossProfitBaht).toBe(420);
    expect(m.marginPercent).toBe(42);
  });
});
