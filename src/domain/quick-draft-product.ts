import type { PriceSheetCategorySlug } from "./price-sheet-normalizer";
import {
  resolveProductDefaultImages,
  type ProductImageSet,
} from "./product-image-map";

const CATEGORY_SKU_PREFIX: Record<string, string> = {
  pork: "PK",
  beef: "BF",
  chicken: "CK",
  fish: "FS",
  "ready-meal": "RM",
};

const KNOWN_IMAGE_SLUGS = new Set<string>([
  "pork",
  "beef",
  "chicken",
  "fish",
  "ready-meal",
]);

export function normalizeProductNameForMatch(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export function findDuplicateProductByName<T extends { name: string }>(
  products: readonly T[],
  candidateName: string
): T | null {
  const target = normalizeProductNameForMatch(candidateName);
  if (!target) return null;
  return (
    products.find((p) => normalizeProductNameForMatch(p.name) === target) ?? null
  );
}

export function buildQuickDraftProductIds(
  categorySlug: string,
  randomHex: string
): { sku: string; slug: string } {
  const cleanHex = randomHex.replace(/[^a-f0-9]/gi, "").slice(0, 6) || "000001";
  const prefix = CATEGORY_SKU_PREFIX[categorySlug] ?? "GD";
  const safeCat =
    categorySlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "item";
  return {
    sku: `SB-${prefix}-${cleanHex.toUpperCase()}`,
    slug: `draft-${safeCat}-${cleanHex.toLowerCase()}`,
  };
}

export function resolveDraftProductImages(
  categorySlug: string,
  cleanName: string
): ProductImageSet {
  const matchedSlug: PriceSheetCategorySlug = KNOWN_IMAGE_SLUGS.has(categorySlug)
    ? (categorySlug as PriceSheetCategorySlug)
    : "pork";
  return resolveProductDefaultImages(matchedSlug, cleanName);
}
