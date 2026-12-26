import {
  formatCatalogForAiPrompt,
  type AiCatalogProduct,
} from "./ai-catalog-context";

export const LIVE_PROMPT_FULL_CATALOG_LIMIT = 15;
export const LIVE_PROMPT_HIGHLIGHT_MAX = 12;

function toWholeBaht(value: number): number {
  return Math.max(0, Math.round(Number(value || 0)));
}

function formatCategorySummary(catalog: AiCatalogProduct[]): string {
  const groups = new Map<string, { count: number; min: number; max: number }>();
  for (const item of catalog) {
    const key = item.categoryName.trim() || "อื่นๆ";
    const price = toWholeBaht(item.activePromoPriceBaht ?? item.priceBaht);
    const cur = groups.get(key);
    if (!cur) {
      groups.set(key, { count: 1, min: price, max: price });
    } else {
      cur.count += 1;
      if (price < cur.min) cur.min = price;
      if (price > cur.max) cur.max = price;
    }
  }
  return Array.from(groups.entries())
    .map(([name, info]) =>
      info.min === info.max
        ? `${name} (${info.count} เมนู ฿${info.min})`
        : `${name} (${info.count} เมนู ฿${info.min}–฿${info.max})`
    )
    .join(" | ");
}

function pickBalancedHighlights(
  catalog: AiCatalogProduct[],
  maxItems: number
): AiCatalogProduct[] {
  const pinned = catalog.filter((p) => Boolean(p.voicePinned)).slice(0, maxItems);
  const pinnedIds = new Set(pinned.map((p) => p.id));
  if (pinned.length >= maxItems) return pinned;

  const prioritized = catalog
    .filter((p) => !pinnedIds.has(p.id))
    .sort((a, b) => {
      const score = (p: AiCatalogProduct) =>
        (p.promoCampaignTitles?.length ? 4 : 0) +
        (p.activePromoPriceBaht != null ? 3 : 0) +
        (p.tag?.trim() ? 2 : 0) +
        (p.isBundle ? 1 : 0);
      return score(b) - score(a);
    });

  const byCategory = new Map<string, AiCatalogProduct[]>();
  for (const item of prioritized) {
    const key = item.categoryName.trim() || "อื่นๆ";
    const list = byCategory.get(key) ?? [];
    list.push(item);
    byCategory.set(key, list);
  }

  const buckets = Array.from(byCategory.values());
  const picked: AiCatalogProduct[] = [...pinned];
  let round = 0;
  while (picked.length < maxItems) {
    let added = false;
    for (const bucket of buckets) {
      const next = bucket[round];
      if (next && picked.length < maxItems) {
        picked.push(next);
        added = true;
      }
    }
    if (!added) break;
    round += 1;
  }
  return picked;
}

export function formatSlimCatalogForLivePrompt(
  catalog: AiCatalogProduct[],
  options?: { maxHighlights?: number; fallbackCatalog?: AiCatalogProduct[] }
): string {
  const fallbackCatalog = options?.fallbackCatalog ?? [];
  if (catalog.length === 0) {
    if (fallbackCatalog.length === 0) {
      return "ยังไม่มีเมนูโปรโมชันหรือเมนูที่บันทึกใน Voice Menu & KM ตอนนี้";
    }
    const fallbackSummary = formatCategorySummary(fallbackCatalog);
    return [
      "ยังไม่มีเมนูโปรโมชันหรือเมนูแนะนำหลักที่ปักหมุดในตอนนี้",
      `หมวดหมู่สินค้าที่เปิดขายในร้าน (${fallbackCatalog.length} รายการ): ${fallbackSummary}`,
      "เมื่อลูกค้าถามหรือสั่งเมนูใดๆ ให้เรียก tool search_catalog ทันที ห้ามเดาและห้ามตอบว่าไม่มีโดยยังไม่เรียก search_catalog",
    ].join("\n");
  }
  if (catalog.length <= LIVE_PROMPT_FULL_CATALOG_LIMIT) {
    const baseBlock = formatCatalogForAiPrompt(catalog, {
      maxItems: LIVE_PROMPT_FULL_CATALOG_LIMIT,
    });
    if (fallbackCatalog.length === 0) return baseBlock;
    return [
      baseBlock,
      `(นอกจากรายการแนะนำข้างบนยังมีสินค้าอื่นอีก ${fallbackCatalog.length} รายการในร้าน — หากลูกค้าถามหรือสั่งเมนูอื่น ให้เรียก tool search_catalog ทันที ห้ามตอบว่าไม่มีโดยไม่ค้นก่อน)`,
    ].join("\n");
  }
  const maxHighlights = options?.maxHighlights ?? LIVE_PROMPT_HIGHLIGHT_MAX;
  const highlights = pickBalancedHighlights(catalog, maxHighlights);
  const summary = formatCategorySummary(catalog);
  const sampleBlock = formatCatalogForAiPrompt(highlights, { maxItems: maxHighlights });

  return [
    `หมวดหมู่ทั้งหมด (${catalog.length} รายการ): ${summary}`,
    `ตัวอย่างเมนูเด่น (${highlights.length} จาก ${catalog.length} รายการ — หากลูกค้าถามหรือสั่งเมนูอื่นที่ไม่อยู่ในตัวอย่าง ให้เรียก tool search_catalog ทันที ห้ามเดาและห้ามบอกว่าไม่มี):`,
    sampleBlock,
  ].join("\n");
}
