import { roundBaht } from "./money";
import {
  computeThaiProductSimilarity,
  isLikelyShippingLine,
} from "./supplier-slip-matcher";
import {
  verifySlipMath,
  type ParsedSupplierSlipData,
  type SlipMathVerification,
} from "./supplier-slip-types";

export const FREEBIE_MAX_LINE_TOTAL_BAHT = 1;

const MIN_CATALOG_MATCH_SCORE = 0.52;

export type NewQuickPoSlipLineAction =
  | "IMPORT_CATALOG"
  | "IMPORT_CUSTOM"
  | "SHIPPING"
  | "SKIP";

export interface CatalogMatchTarget {
  id: string;
  sku: string;
  name: string;
}

export interface MatchedCatalogSlipLine {
  index: number;
  receiptName: string;
  qty: number;
  unitPriceBaht: number;
  lineTotalBaht: number;
  isFreebie: boolean;
  action: NewQuickPoSlipLineAction;
  matchedProductId: string | null;
  matchedSku: string | null;
  matchedProductName: string | null;
  matchScore: number;
}

export interface QuickPoSlipCatalogMatchResult {
  mathCheck: SlipMathVerification;
  lines: MatchedCatalogSlipLine[];
  detectedShippingBaht: number;
  freebieCount: number;
  matchedCatalogCount: number;
  customCount: number;
}

export function isFreebieSlipLine(lineTotalBaht: number): boolean {
  if (!Number.isFinite(lineTotalBaht)) return false;
  return roundBaht(lineTotalBaht) >= 0 && roundBaht(lineTotalBaht) <= FREEBIE_MAX_LINE_TOTAL_BAHT;
}

export function matchParsedSlipToCatalogProducts(
  parsed: ParsedSupplierSlipData,
  catalogProducts: ReadonlyArray<CatalogMatchTarget>
): QuickPoSlipCatalogMatchResult {
  const mathCheck = verifySlipMath(parsed);
  const shippingIndices = new Set<number>();
  let detectedShippingBaht = 0;

  parsed.items.forEach((item, index) => {
    if (isLikelyShippingLine(item.name)) {
      shippingIndices.add(index);
      detectedShippingBaht = roundBaht(
        detectedShippingBaht + Math.max(0, item.lineTotalBaht)
      );
    }
  });

  const candidates: Array<{ lineIdx: number; productId: string; score: number }> = [];
  parsed.items.forEach((item, lineIdx) => {
    if (shippingIndices.has(lineIdx)) return;
    for (const prod of catalogProducts) {
      const score = computeThaiProductSimilarity(item.name, prod.name);
      if (score >= MIN_CATALOG_MATCH_SCORE) {
        candidates.push({ lineIdx, productId: prod.id, score });
      }
    }
  });

  candidates.sort((a, b) => b.score - a.score);
  const assignedLine = new Map<number, { productId: string; score: number }>();
  const usedProductIds = new Set<string>();

  for (const cand of candidates) {
    if (assignedLine.has(cand.lineIdx) || usedProductIds.has(cand.productId)) continue;
    assignedLine.set(cand.lineIdx, { productId: cand.productId, score: cand.score });
    usedProductIds.add(cand.productId);
  }

  const productById = new Map(catalogProducts.map((p) => [p.id, p]));
  let freebieCount = 0;
  let matchedCatalogCount = 0;
  let customCount = 0;

  const lines: MatchedCatalogSlipLine[] = parsed.items.map((item, index) => {
    const safeQty = Math.max(1, Math.round(item.qty || 1));
    const safeLineTotal = roundBaht(Math.max(0, item.lineTotalBaht));
    const unitPriceBaht =
      safeLineTotal <= 0
        ? 0
        : item.unitPriceBaht > 0
          ? roundBaht(item.unitPriceBaht)
          : roundBaht(safeLineTotal / safeQty);

    if (shippingIndices.has(index)) {
      return {
        index,
        receiptName: item.name,
        qty: safeQty,
        unitPriceBaht,
        lineTotalBaht: safeLineTotal,
        isFreebie: false,
        action: "SHIPPING",
        matchedProductId: null,
        matchedSku: null,
        matchedProductName: null,
        matchScore: 1,
      };
    }

    const freebie = isFreebieSlipLine(safeLineTotal);
    if (freebie) freebieCount += 1;

    const match = assignedLine.get(index);
    const prod = match ? productById.get(match.productId) : undefined;
    if (prod && match) {
      matchedCatalogCount += 1;
      return {
        index,
        receiptName: item.name,
        qty: safeQty,
        unitPriceBaht,
        lineTotalBaht: safeLineTotal,
        isFreebie: freebie,
        action: "IMPORT_CATALOG",
        matchedProductId: prod.id,
        matchedSku: prod.sku,
        matchedProductName: prod.name,
        matchScore: match.score,
      };
    }

    customCount += 1;
    return {
      index,
      receiptName: item.name,
      qty: safeQty,
      unitPriceBaht,
      lineTotalBaht: safeLineTotal,
      isFreebie: freebie,
      action: "IMPORT_CUSTOM",
      matchedProductId: null,
      matchedSku: null,
      matchedProductName: null,
      matchScore: 0,
    };
  });

  return {
    mathCheck,
    lines,
    detectedShippingBaht,
    freebieCount,
    matchedCatalogCount,
    customCount,
  };
}
