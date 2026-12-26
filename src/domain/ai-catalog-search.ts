import type { AiCatalogProduct, AiCatalogSearchHit } from "./ai-catalog-context";

const QUERY_SYNONYMS: Array<[RegExp, string]> = [
  [/สเต[๊็]ก/g, "สเต๊ก"],
  [/หมุ/g, "หมู"],
  [/พ[๊็]?อ[ร์ค]?ค\s*ช[๊็]?อป|พอก\s*ชอป|พร้อม\s*ช่อง|พอร์ค\s*ช็อป|pork\s*chop/gi, "พอร์คชอป"],
  [/ริป\s*อาย|rib\s*eye/gi, "ริบอาย"],
  [/ที\s*โบน|t[\s-]*bone/gi, "ทีโบน"],
  [/สตริป\s*ลอย(?:น์)?|strip\s*loin/gi, "สตริปลอยน์"],
  [/เซอร์\s*ลอย(?:น์)?|sirloin/gi, "เซอร์ลอยน์"],
  [/แซล\s*ม[่็]?อน|salmon/gi, "แซลมอน"],
  [/ซา\s*บะ|saba/gi, "ซาบะ"],
  [/แบล[๊็]?ค\s*เปป\s*เปอร?์?|black\s*pepper/gi, "แบล็คเปปเปอร์"],
  [/พรี\s*เม[ีี่]ยม|premium/gi, "premium"],
];

const CATEGORY_PRIORITY: Array<(name: string) => boolean> = [
  (n) => /หมู|pork/i.test(n),
  (n) => /เนื้อ|วัว|beef/i.test(n),
  (n) => /ไก่|chicken/i.test(n),
  (n) => /ปลา|fish/i.test(n),
  (n) => /เซ็ต|set/i.test(n),
  (n) => /พร้อมทาน|ready/i.test(n),
];

const THAI_COMPOUND_PREFIX_RE = /^(?:สเต๊ก|เมนู|ชุด|เซ็ต)(.+)$/;
const SEARCH_STOPWORD_RE = /^(?:สเต๊ก|เมนู|มี|ไหม|เอา|ขอ|สั่ง|ซอง|แพ็ค|ชิ้น)$/;

export function categoryRank(categoryName: string): number {
  const idx = CATEGORY_PRIORITY.findIndex((fn) => fn(categoryName));
  return idx === -1 ? CATEGORY_PRIORITY.length : idx;
}

function toWholeBaht(value: number): number {
  return Math.max(0, Math.round(Number(value || 0)));
}

export function normalizeAiCatalogQuery(raw: string): string {
  let out = raw.toLowerCase().trim();
  for (const [pattern, replacement] of QUERY_SYNONYMS) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, " ").trim();
}

export function extractAiCatalogTokens(normQuery: string): string[] {
  const rawTokens = normQuery.split(/[\s,/+-]+/).filter((t) => t.length >= 2);
  const tokens = new Set<string>();
  for (const token of rawTokens) {
    if (SEARCH_STOPWORD_RE.test(token)) continue;
    tokens.add(token);
    const stripped = token.match(THAI_COMPOUND_PREFIX_RE)?.[1]?.trim();
    if (stripped && stripped.length >= 2 && !SEARCH_STOPWORD_RE.test(stripped)) {
      tokens.add(stripped);
    }
  }
  return Array.from(tokens);
}

export function searchAiCatalog(
  catalog: AiCatalogProduct[],
  query: string,
  categoryHint?: string,
  limit = 12
): AiCatalogSearchHit[] {
  const normQuery = normalizeAiCatalogQuery(query);
  const normCat = categoryHint ? normalizeAiCatalogQuery(categoryHint) : "";
  const tokens = extractAiCatalogTokens(normQuery);

  const scored: Array<{ item: AiCatalogProduct; score: number }> = [];
  for (const item of catalog) {
    const aliasText = item.voiceAliases?.join(" ") ?? "";
    const promoText =
      item.activePromoPriceBaht != null || (item.promoCampaignTitles?.length ?? 0) > 0
        ? `${item.promoCampaignTitles?.join(" ") ?? ""} โปรโมชัน โปรโมชั่น โปร ลดราคา ราคาพิเศษ`
        : "";
    const haystack = normalizeAiCatalogQuery(
      `${item.name} ${item.voiceName ?? ""} ${aliasText} ${item.voiceNote ?? ""} ${promoText} ${item.categoryName}`
    );
    const catNorm = normalizeAiCatalogQuery(item.categoryName);
    let score = 0;

    if (normCat && catNorm.includes(normCat)) score += 4;
    if (normQuery.length >= 2 && haystack.includes(normQuery)) score += 10;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 3;
    }

    if (score > 0) scored.push({ item, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || categoryRank(a.item.categoryName) - categoryRank(b.item.categoryName))
    .slice(0, Math.max(1, limit))
    .map(({ item }) => ({
      productId: item.id,
      name: item.name,
      ...(item.voiceName?.trim() ? { voiceName: item.voiceName.trim() } : {}),
      ...(item.voiceNote?.trim() ? { voiceNote: item.voiceNote.trim() } : {}),
      categoryName: item.categoryName,
      weightGrams: item.weightGrams ?? null,
      priceBaht: toWholeBaht(item.priceBaht),
      wholesalePriceBaht: toWholeBaht(item.wholesalePriceBaht),
      bulkPriceBaht: item.bulkPriceBaht != null ? toWholeBaht(item.bulkPriceBaht) : null,
      bulkMinQty: item.bulkMinQty ?? 0,
      activePromoPriceBaht: item.activePromoPriceBaht != null ? toWholeBaht(item.activePromoPriceBaht) : null,
      isPreorder: item.availableStock === 0,
    }));
}
