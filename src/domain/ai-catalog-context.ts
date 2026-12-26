import { categoryRank } from "./ai-catalog-search";

export {
  extractAiCatalogTokens,
  normalizeAiCatalogQuery,
  searchAiCatalog,
} from "./ai-catalog-search";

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

export function pickPopularCatalogSamples<T extends AiCatalogProduct>(catalog: T[], limit = 4): T[] {
  const featured = catalog.filter((p) => Boolean(p.tag?.trim()) || Boolean(p.isBundle));
  return selectBalancedItems(featured.length >= limit ? featured : catalog, limit);
}

export function buildSttCatalogHints(catalog: AiCatalogProduct[], maxHints = 40): string[] {
  const balanced = selectBalancedItems(catalog, maxHints);
  return Array.from(new Set(balanced.map((p) => p.name.trim()).filter(Boolean))).slice(0, maxHints);
}
