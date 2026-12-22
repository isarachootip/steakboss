export interface AiCatalogProduct {
  id: string;
  name: string;
  categoryName: string;
  categorySlug?: string;
  weightGrams?: number;
  priceBaht: number;
  wholesalePriceBaht: number;
  bulkPriceBaht?: number | null;
  bulkMinQty?: number;
  activePromoPriceBaht?: number | null;
  availableStock?: number;
  tag?: string;
  isBundle?: boolean;
  voiceName?: string;
  voiceAliases?: string[];
  voiceNote?: string;
  voicePinned?: boolean;
  promoCampaignTitles?: string[];
}

export interface AiCatalogSearchHit {
  productId: string;
  name: string;
  voiceName?: string;
  voiceNote?: string;
  categoryName: string;
  weightGrams: number | null;
  priceBaht: number;
  wholesalePriceBaht: number;
  bulkPriceBaht: number | null;
  bulkMinQty: number;
  activePromoPriceBaht: number | null;
  isPreorder: boolean;
}

export const DEFAULT_AI_CATALOG_PROMPT_MAX = 250;

const QUERY_SYNONYMS: Array<[RegExp, string]> = [
  [/สเต[๊็]ก/g, "สเต๊ก"],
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

function categoryRank(categoryName: string): number {
  const idx = CATEGORY_PRIORITY.findIndex((fn) => fn(categoryName));
  return idx === -1 ? CATEGORY_PRIORITY.length : idx;
}

export function normalizeAiCatalogQuery(raw: string): string {
  let out = raw.toLowerCase().trim();
  for (const [pattern, replacement] of QUERY_SYNONYMS) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, " ").trim();
}

function groupByCategoryOrdered<T extends AiCatalogProduct>(
  catalog: T[]
): Array<[string, T[]]> {
  const groups = new Map<string, T[]>();
  for (const item of catalog) {
    const key = item.categoryName.trim() || "อื่นๆ";
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  return Array.from(groups.entries()).sort(([a], [b]) => categoryRank(a) - categoryRank(b));
}

function selectBalancedItems<T extends AiCatalogProduct>(
  catalog: T[],
  maxItems: number
): T[] {
  if (catalog.length <= maxItems) return catalog;
  const groups = groupByCategoryOrdered(catalog).map(([, items]) => items);
  const picked: T[] = [];
  let round = 0;
  while (picked.length < maxItems) {
    let addedInRound = false;
    for (const items of groups) {
      if (round < items.length && picked.length < maxItems) {
        picked.push(items[round]!);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }
  return picked;
}

function toWholeBaht(value: number): number {
  return Math.max(0, Math.round(Number(value || 0)));
}

function formatCatalogLine(item: AiCatalogProduct): string {
  const weight = item.weightGrams && item.weightGrams > 0 ? ` ${item.weightGrams}g` : "";
  const retail = toWholeBaht(item.priceBaht);
  const wholesale = toWholeBaht(item.wholesalePriceBaht);
  const promo = item.activePromoPriceBaht != null && item.activePromoPriceBaht >= 0
    ? ` โปรพิเศษ฿${toWholeBaht(item.activePromoPriceBaht)}` : "";
  const bulk = item.bulkPriceBaht != null && item.bulkPriceBaht > 0 && (item.bulkMinQty ?? 0) > 0
    ? ` โปร${item.bulkMinQty}ชิ้น฿${toWholeBaht(item.bulkPriceBaht)}` : "";
  const preorder = item.availableStock === 0 ? " [พรีออเดอร์]" : "";
  const label = item.voiceName?.trim() || item.name;
  const note = item.voiceNote?.trim() ? ` (${item.voiceNote.trim().slice(0, 48)})` : "";
  return `${item.id} | ${label}${weight} ปลีก฿${retail}/ส่ง฿${wholesale}${promo}${bulk}${note}${preorder}`;
}

export function formatCatalogForAiPrompt(
  catalog: AiCatalogProduct[],
  options?: { maxItems?: number }
): string {
  const maxItems = options?.maxItems ?? DEFAULT_AI_CATALOG_PROMPT_MAX;
  const selected = selectBalancedItems(catalog, maxItems);
  const grouped = groupByCategoryOrdered(selected);

  return grouped
    .map(([cat, items]) => `[${cat}]\n${items.map(formatCatalogLine).join("\n")}`)
    .join("\n\n");
}

export function searchAiCatalog(
  catalog: AiCatalogProduct[],
  query: string,
  categoryHint?: string,
  limit = 12
): AiCatalogSearchHit[] {
  const normQuery = normalizeAiCatalogQuery(query);
  const normCat = categoryHint ? normalizeAiCatalogQuery(categoryHint) : "";
  const tokens = normQuery
    .split(/[\s,/+-]+/)
    .filter((t) => t.length >= 2 && !/^(สเต๊ก|เมนู|มี|ไหม|เอา|ขอ|สั่ง|ซอง|แพ็ค|ชิ้น)$/.test(t));

  const scored: Array<{ item: AiCatalogProduct; score: number }> = [];
  for (const item of catalog) {
    const aliasText = item.voiceAliases?.join(" ") ?? "";
    const promoText =
      item.activePromoPriceBaht != null || (item.promoCampaignTitles?.length ?? 0) > 0
        ? `${item.promoCampaignTitles?.join(" ") ?? ""} โปรโมชัน โปรโมชั่น โปร ลดราคา ราคาพิเศษ`
        : "";
    const haystack = normalizeAiCatalogQuery(`${item.name} ${item.voiceName ?? ""} ${aliasText} ${item.voiceNote ?? ""} ${promoText} ${item.categoryName}`);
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

export function pickPopularCatalogSamples<T extends AiCatalogProduct>(catalog: T[], limit = 4): T[] {
  const featured = catalog.filter((p) => Boolean(p.tag?.trim()) || Boolean(p.isBundle));
  return selectBalancedItems(featured.length >= limit ? featured : catalog, limit);
}

export function buildSttCatalogHints(catalog: AiCatalogProduct[], maxHints = 40): string[] {
  const balanced = selectBalancedItems(catalog, maxHints);
  return Array.from(new Set(balanced.map((p) => p.name.trim()).filter(Boolean))).slice(0, maxHints);
}
