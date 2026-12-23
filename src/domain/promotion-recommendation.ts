import { formatBaht } from "@/lib/format";
import type { LivePromotionSummary } from "@/schemas/live-voice.schema";
import {
  pickPopularCatalogSamples,
  type AiCatalogProduct,
} from "./ai-catalog-context";
import type { PromotionDto } from "./promotion-types";
import {
  formatPromoCampaignMeta,
  formatPromotionDateRange,
} from "./voice-promotion-context";

export interface PromoFirstSample {
  name: string;
  priceBaht: number;
  promoPriceBaht?: number | null;
  campaignTitle?: string;
}

function toWholeBaht(value: number): number {
  return Math.max(0, Math.round(Number(value || 0)));
}

export function buildLivePromoGreetingHint(
  activePromotions: readonly LivePromotionSummary[]
): string | null {
  const lead = activePromotions[0];
  if (!lead) return null;

  const topItems = lead.items
    .slice(0, 2)
    .map((item) => `${item.productName} ${toWholeBaht(item.promoPriceBaht)} บาท`)
    .join(" และ ");

  if (topItems) {
    return `สวัสดีค่ะ น้อง Jessy สเต๊กบอสส์ค่ะ ช่วงนี้มี ${lead.title} เช่น ${topItems} สนใจรับตัวไหนกี่แพ็คดีคะ?`;
  }
  const meta = formatPromoCampaignMeta(lead.subtitle, lead.description, 60);
  const metaPart = meta ? ` ${meta}` : "";
  return `สวัสดีค่ะ น้อง Jessy สเต๊กบอสส์ค่ะ ช่วงนี้มี ${lead.title}${metaPart} สนใจรับเมนูไหนกี่แพ็คดีคะ?`;
}

export function buildPromotionPromptSummary(
  promotions: readonly PromotionDto[],
  maxCampaigns = 4,
  maxItemsPerCampaign = 6
): string {
  if (promotions.length === 0) return "";

  return promotions
    .slice(0, maxCampaigns)
    .map((promo) => {
      const badge = promo.badgeText?.trim() ? ` [${promo.badgeText.trim()}]` : "";
      const dates = formatPromotionDateRange(promo.startDate, promo.endDate);
      const datePart = dates ? ` (${dates})` : "";
      const meta = formatPromoCampaignMeta(promo.subtitle, promo.description, 100);
      const metaPart = meta ? ` — ${meta}` : "";
      const itemsText = promo.items
        .slice(0, maxItemsPerCampaign)
        .map(
          (item) =>
            `${item.productName} ปกติ ฿${toWholeBaht(item.regularPriceBaht)} เหลือ ฿${toWholeBaht(item.promoPriceBaht)} [id:${item.productId}]`
        )
        .join(", ");
      const itemPart = itemsText ? ` | เมนูร่วมโปร: ${itemsText}` : "";
      return `- ${promo.title.trim()}${badge}${datePart}${metaPart}${itemPart}`;
    })
    .join("\n");
}

export function formatPromotionChatSection(
  promotions: readonly PromotionDto[],
  maxCampaigns = 3,
  maxItemsPerCampaign = 6
): string {
  if (promotions.length === 0) return "";

  const blocks = promotions.slice(0, maxCampaigns).map((promo) => {
    const dates = formatPromotionDateRange(promo.startDate, promo.endDate);
    const datePart = dates ? ` (${dates})` : "";
    const meta = formatPromoCampaignMeta(promo.subtitle, promo.description, 90);
    const header = `🔥 ${promo.title.trim()}${datePart}${meta ? ` — ${meta}` : ""}`;
    const itemLines = promo.items
      .slice(0, maxItemsPerCampaign)
      .map(
        (item) =>
          `• ${item.productName} พิเศษ ${formatBaht(toWholeBaht(item.promoPriceBaht))} (ปกติ ${formatBaht(toWholeBaht(item.regularPriceBaht))})`
      );
    return [header, ...itemLines].join("\n");
  });

  return `🎁 โปรโมชันแนะนำตอนนี้:\n${blocks.join("\n\n")}`;
}

export function pickPromotionFirstSamples<T extends AiCatalogProduct>(
  catalog: T[],
  promotions: readonly PromotionDto[],
  limit = 4
): PromoFirstSample[] {
  const picked: PromoFirstSample[] = [];
  const seenIds = new Set<string>();

  for (const promo of promotions) {
    const campaignTitle = promo.title.trim();
    for (const item of promo.items) {
      if (picked.length >= limit) break;
      if (seenIds.has(item.productId)) continue;
      seenIds.add(item.productId);
      picked.push({
        name: item.productName,
        priceBaht: toWholeBaht(item.regularPriceBaht),
        promoPriceBaht: toWholeBaht(item.promoPriceBaht),
        campaignTitle: campaignTitle || undefined,
      });
    }
    if (picked.length >= limit) break;
  }

  for (const p of catalog) {
    if (picked.length >= limit) break;
    if (seenIds.has(p.id) || p.activePromoPriceBaht == null) continue;
    seenIds.add(p.id);
    picked.push({
      name: p.name,
      priceBaht: toWholeBaht(p.priceBaht),
      promoPriceBaht: toWholeBaht(p.activePromoPriceBaht),
    });
  }

  if (picked.length < limit) {
    const fallback = pickPopularCatalogSamples(
      catalog.filter((p) => !seenIds.has(p.id)),
      limit - picked.length
    );
    for (const p of fallback) {
      picked.push({
        name: p.name,
        priceBaht: toWholeBaht(p.priceBaht),
      });
    }
  }

  return picked.slice(0, limit);
}
