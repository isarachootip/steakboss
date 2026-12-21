import { describe, expect, it } from "vitest";
import { SEED_RETAIL_ROUNDING_TARGETS } from "../../prisma/seed-catalog";
import {
  computeLegacyFractionalRetailBaht,
  planWholeBahtRetailPriceUpdates,
} from "@/domain/price-sheet-sync";

describe("whole-baht retail price sync domain helper", () => {
  it("computes legacy unrounded retail prices for single-piece and multi-pack items", () => {
    expect(computeLegacyFractionalRetailBaht(45, 1)).toBe(56.25);
    expect(computeLegacyFractionalRetailBaht(70, 1)).toBe(87.5);
    expect(computeLegacyFractionalRetailBaht(115, 1)).toBe(143.75);
    expect(computeLegacyFractionalRetailBaht(25, 5)).toBe(156.25);
    expect(computeLegacyFractionalRetailBaht(9, 10)).toBe(112.5);
    expect(computeLegacyFractionalRetailBaht(26, 5)).toBe(162.5);
    expect(computeLegacyFractionalRetailBaht(44, 1)).toBe(55);
  });

  it("plans updates only for untouched legacy fractional rows and preserves admin edits", () => {
    const seedItems = [
      {
        slug: "sauce-500g",
        priceBaht: 56,
        wholesalePriceBaht: 45,
        legacyFractionalPriceBaht: 56.25,
      },
      {
        slug: "easy-chicken-5",
        priceBaht: 155,
        wholesalePriceBaht: 125,
        legacyFractionalPriceBaht: 156.25,
      },
      {
        slug: "pork-chop-kp",
        priceBaht: 65,
        wholesalePriceBaht: 52,
        legacyFractionalPriceBaht: 65,
      },
      {
        slug: "edited-by-admin",
        priceBaht: 144,
        wholesalePriceBaht: 115,
        legacyFractionalPriceBaht: 143.75,
      },
      {
        slug: "already-synced",
        priceBaht: 88,
        wholesalePriceBaht: 70,
        legacyFractionalPriceBaht: 87.5,
      },
    ];

    const existingRows = [
      { id: "id-1", slug: "sauce-500g", priceBaht: 56.25, wholesalePriceBaht: 45 },
      { id: "id-2", slug: "easy-chicken-5", priceBaht: 156.25, wholesalePriceBaht: 125 },
      { id: "id-3", slug: "pork-chop-kp", priceBaht: 99, wholesalePriceBaht: 88 },
      { id: "id-4", slug: "edited-by-admin", priceBaht: 150, wholesalePriceBaht: 115 },
      { id: "id-5", slug: "already-synced", priceBaht: 88, wholesalePriceBaht: 70 },
    ];

    const updates = planWholeBahtRetailPriceUpdates(existingRows, seedItems);

    expect(updates).toEqual([
      { id: "id-1", slug: "sauce-500g", oldPriceBaht: 56.25, newPriceBaht: 56 },
      { id: "id-2", slug: "easy-chicken-5", oldPriceBaht: 156.25, newPriceBaht: 155 },
    ]);

    // Idempotent once applied
    const afterApply = existingRows.map((row) => {
      const hit = updates.find((u) => u.id === row.id);
      return hit ? { ...row, priceBaht: hit.newPriceBaht } : row;
    });
    expect(planWholeBahtRetailPriceUpdates(afterApply, seedItems)).toEqual([]);
  });

  it("plans exactly 40 updates against the full 88-item seed catalog when migrating legacy fractional DB rows", () => {
    const simulatedLegacyDb = SEED_RETAIL_ROUNDING_TARGETS.map((t, idx) => ({
      id: `prod-${idx + 1}`,
      slug: t.slug,
      priceBaht: t.legacyFractionalPriceBaht,
      wholesalePriceBaht: t.wholesalePriceBaht,
    }));

    const updates = planWholeBahtRetailPriceUpdates(
      simulatedLegacyDb,
      SEED_RETAIL_ROUNDING_TARGETS
    );

    expect(updates).toHaveLength(40);
    expect(updates.every((u) => Number.isInteger(u.newPriceBaht))).toBe(true);
    expect(updates.every((u) => !Number.isInteger(u.oldPriceBaht))).toBe(true);
  });
});
