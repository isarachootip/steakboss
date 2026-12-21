import { multiplyBaht, roundBaht } from "./money";

export interface ExistingProductPriceRow {
  id: string;
  slug: string;
  priceBaht: number;
  wholesalePriceBaht: number;
}

export interface SeedRetailPriceTarget {
  slug: string;
  priceBaht: number;
  wholesalePriceBaht: number;
  legacyFractionalPriceBaht: number;
}

export interface WholeBahtPriceUpdate {
  id: string;
  slug: string;
  oldPriceBaht: number;
  newPriceBaht: number;
}

/**
 * Computes the previous unrounded retail price (`wholesale * 1.25 * packMultiplier`)
 * stored before whole-baht Excel rounding was introduced.
 */
export function computeLegacyFractionalRetailBaht(
  rawWholesaleUnitBaht: number,
  packMultiplier: number
): number {
  if (rawWholesaleUnitBaht <= 0 || packMultiplier <= 0) return 0;
  return multiplyBaht(roundBaht(rawWholesaleUnitBaht * 1.25), packMultiplier);
}

/**
 * Selects only existing DB rows whose retail and wholesale prices still match
 * the legacy unrounded seed values, so manual admin price edits are preserved.
 */
export function planWholeBahtRetailPriceUpdates(
  existingRows: readonly ExistingProductPriceRow[],
  seedTargets: readonly SeedRetailPriceTarget[]
): WholeBahtPriceUpdate[] {
  const existingBySlug = new Map(existingRows.map((row) => [row.slug, row]));
  const updates: WholeBahtPriceUpdate[] = [];

  for (const target of seedTargets) {
    if (target.legacyFractionalPriceBaht === target.priceBaht) continue;
    const existing = existingBySlug.get(target.slug);
    if (!existing) continue;

    if (
      roundBaht(existing.priceBaht) === roundBaht(target.legacyFractionalPriceBaht) &&
      roundBaht(existing.wholesalePriceBaht) === roundBaht(target.wholesalePriceBaht)
    ) {
      updates.push({
        id: existing.id,
        slug: target.slug,
        oldPriceBaht: existing.priceBaht,
        newPriceBaht: target.priceBaht,
      });
    }
  }

  return updates;
}
