import { roundBaht } from "./money";
import {
  verifySlipMath,
  type MatchedSlipLine,
  type ParsedSupplierSlipData,
  type PoItemMatchTarget,
  type SupplierSlipMatchResult,
} from "./supplier-slip-types";

export * from "./supplier-slip-types";

const SHIPPING_LINE_REGEX =
  /(ค่าส่ง|ค่าจัดส่ง|ค่าขนส่ง|ลังโฟม|รถเย็น|shipping|delivery|freight)/i;

const PRICE_TAG_NOISE_REGEX =
  /\((?:ราคาส่ง|ราคาขายส่ง|ราคาโปร[^)]*|ราคา)\)|ราคาส่ง\d*|ราคาโปร\d*/gi;

const MIN_AUTO_MATCH_SCORE = 0.52;

export function isLikelyShippingLine(name: string): boolean {
  const cleaned = name.replace(PRICE_TAG_NOISE_REGEX, "").trim();
  return SHIPPING_LINE_REGEX.test(cleaned);
}

export function normalizeThaiProductName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(PRICE_TAG_NOISE_REGEX, "")
    .replace(/^ส\.\s*/u, "")
    .replace(/[()[\]{}\-_/+.,:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildCharBigrams(value: string): string[] {
  const compact = value.replace(/\s+/g, "");
  if (compact.length <= 2) return compact ? [compact] : [];
  const bigrams: string[] = [];
  for (let i = 0; i < compact.length - 1; i += 1) {
    bigrams.push(compact.slice(i, i + 2));
  }
  return bigrams;
}

export function computeThaiProductSimilarity(a: string, b: string): number {
  const na = normalizeThaiProductName(a);
  const nb = normalizeThaiProductName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const shorter = Math.min(na.length, nb.length);
    const longer = Math.max(na.length, nb.length);
    return Number((0.75 + 0.25 * (shorter / longer)).toFixed(3));
  }

  const bigramsA = buildCharBigrams(na);
  const bigramsB = buildCharBigrams(nb);
  if (bigramsA.length === 0 || bigramsB.length === 0) return 0;

  const counts = new Map<string, number>();
  for (const bg of bigramsA) counts.set(bg, (counts.get(bg) ?? 0) + 1);
  let overlap = 0;
  for (const bg of bigramsB) {
    const remain = counts.get(bg) ?? 0;
    if (remain > 0) {
      overlap += 1;
      counts.set(bg, remain - 1);
    }
  }
  return Number(((2 * overlap) / (bigramsA.length + bigramsB.length)).toFixed(3));
}

export function matchParsedSlipToPoItems(
  parsed: ParsedSupplierSlipData,
  poItems: ReadonlyArray<PoItemMatchTarget>
): SupplierSlipMatchResult {
  const mathCheck = verifySlipMath(parsed);
  const shippingIndices = new Set<number>();
  let detectedShippingBaht = 0;

  parsed.items.forEach((item, index) => {
    if (isLikelyShippingLine(item.name)) {
      shippingIndices.add(index);
      detectedShippingBaht = roundBaht(detectedShippingBaht + Math.max(0, item.lineTotalBaht));
    }
  });

  const candidates: Array<{ lineIdx: number; poId: string; score: number }> = [];
  parsed.items.forEach((item, lineIdx) => {
    if (shippingIndices.has(lineIdx)) return;
    for (const poItem of poItems) {
      const score = computeThaiProductSimilarity(item.name, poItem.productNameSnapshot);
      if (score >= MIN_AUTO_MATCH_SCORE) {
        candidates.push({ lineIdx, poId: poItem.id, score });
      }
    }
  });

  candidates.sort((a, b) => b.score - a.score);
  const assignedLine = new Map<number, { poId: string; score: number }>();
  const usedPoIds = new Set<string>();

  for (const cand of candidates) {
    if (assignedLine.has(cand.lineIdx) || usedPoIds.has(cand.poId)) continue;
    assignedLine.set(cand.lineIdx, { poId: cand.poId, score: cand.score });
    usedPoIds.add(cand.poId);
  }

  const lines: MatchedSlipLine[] = parsed.items.map((item, index) => {
    const safeQty = Math.max(1, Math.round(item.qty || 1));
    const safeLineTotal = roundBaht(Math.max(0, item.lineTotalBaht));
    const unitPriceBaht =
      item.unitPriceBaht > 0
        ? roundBaht(item.unitPriceBaht)
        : roundBaht(safeLineTotal / safeQty);

    if (shippingIndices.has(index)) {
      return {
        index,
        receiptName: item.name,
        qty: safeQty,
        unitPriceBaht,
        lineTotalBaht: safeLineTotal,
        action: "SHIPPING",
        matchedPoItemId: null,
        matchScore: 1,
      };
    }

    const match = assignedLine.get(index);
    return {
      index,
      receiptName: item.name,
      qty: safeQty,
      unitPriceBaht,
      lineTotalBaht: safeLineTotal,
      action: match ? "UPDATE_ITEM" : "ADD_ITEM",
      matchedPoItemId: match?.poId ?? null,
      matchScore: match?.score ?? 0,
    };
  });

  const unmatchedPoItemIds = poItems
    .filter((poItem) => !usedPoIds.has(poItem.id))
    .map((poItem) => poItem.id);

  return { mathCheck, lines, detectedShippingBaht, unmatchedPoItemIds };
}
