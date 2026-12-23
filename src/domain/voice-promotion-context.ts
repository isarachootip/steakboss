import type { PromotionDto } from "./promotion-types";
import type { VoiceMaskOverlay } from "./voice-menu-mask";
import type { LivePromotionSummary } from "@/schemas/live-voice.schema";
import type { LiveVoiceKmItem } from "@/schemas/voice-km.schema";

const THAI_MONTHS = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
] as const;

function toWholeBaht(value: number): number {
  return Math.max(0, Math.round(Number(value || 0)));
}

function formatThaiShortDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const bkkMs = parsed.getTime() + 7 * 60 * 60 * 1000;
  const d = new Date(bkkMs);
  const day = d.getUTCDate();
  const month = THAI_MONTHS[d.getUTCMonth()] ?? "";
  return `${day} ${month}`;
}

export function formatPromotionDateRange(
  startDate: string | null,
  endDate: string | null
): string | null {
  const start = formatThaiShortDate(startDate);
  const end = formatThaiShortDate(endDate);
  if (start && end) return `${start} – ${end}`;
  if (end) return `ถึง ${end}`;
  if (start) return `เริ่ม ${start}`;
  return null;
}

export function buildLivePromotionSummaries(
  promotions: readonly PromotionDto[],
  masks: Map<string, VoiceMaskOverlay>
): LivePromotionSummary[] {
  return promotions.map((promo) => {
    const visibleItems = promo.items
      .filter((item) => {
        const mask = masks.get(item.productId);
        return !mask || mask.isVisible;
      })
      .map((item) => {
        const mask = masks.get(item.productId);
        const displayName = mask?.voiceName.trim() || item.productName;
        return {
          productId: item.productId,
          productName: displayName,
          regularPriceBaht: toWholeBaht(item.regularPriceBaht),
          promoPriceBaht: toWholeBaht(item.promoPriceBaht),
        };
      });

    return {
      id: promo.id,
      title: promo.title.trim(),
      badgeText: promo.badgeText?.trim() || null,
      subtitle: promo.subtitle?.trim() || null,
      description: promo.description?.trim() || null,
      dateRangeText: formatPromotionDateRange(promo.startDate, promo.endDate),
      items: visibleItems,
    };
  });
}

export function formatPromoCampaignMeta(
  subtitle: string | null | undefined,
  description: string | null | undefined,
  maxLen = 100
): string {
  const parts: string[] = [];
  const sub = subtitle?.trim();
  const desc = description?.trim();
  if (sub) parts.push(sub);
  if (desc && desc !== sub) parts.push(desc);
  if (parts.length === 0) return "";
  return parts.join(" · ").slice(0, maxLen);
}

export function formatActivePromotionsForLivePrompt(
  promotions: readonly LivePromotionSummary[]
): string {
  if (promotions.length === 0) return "";
  const lines = promotions.slice(0, 6).map((promo) => {
    const badge = promo.badgeText ? ` [${promo.badgeText}]` : "";
    const dates = promo.dateRangeText ? ` (${promo.dateRangeText})` : "";
    const desc = formatPromoCampaignMeta(promo.subtitle, promo.description, 100);
    const descPart = desc ? ` — ${desc}` : "";
    const itemSummary = promo.items
      .slice(0, 6)
      .map(
        (item) =>
          `${item.productName} ปกติ ฿${toWholeBaht(item.regularPriceBaht)} เหลือ ฿${toWholeBaht(item.promoPriceBaht)} [id:${item.productId}]`
      )
      .join(", ");
    const itemPart = itemSummary ? ` | เมนูร่วมโปร: ${itemSummary}` : "";
    return `- ${promo.title}${badge}${dates}${descPart}${itemPart}`;
  });

  return [
    "แคมเปญโปรโมชันที่กำลังใช้งานตอนนี้ (ลำดับความสำคัญสูงสุด — แนะนำลูกค้าก่อนเป็นลำดับแรกตั้งแต่เปิดสาย และทุกครั้งที่ลูกค้าขอคำแนะนำเมนูหรือถามโปรโมชัน):",
    ...lines,
  ].join("\n");
}

export function buildVoiceKmFromPromotions(
  promotions: readonly PromotionDto[],
  masks: Map<string, VoiceMaskOverlay>
): LiveVoiceKmItem[] {
  const summaries = buildLivePromotionSummaries(promotions, masks);
  return summaries.map((promo) => {
    const datePart = promo.dateRangeText ? ` ช่วงวันที่ ${promo.dateRangeText}` : "";
    const itemSpoken = promo.items
      .slice(0, 5)
      .map(
        (item) =>
          `${item.productName} ปกติ ${toWholeBaht(item.regularPriceBaht)} บาท เหลือ ${toWholeBaht(item.promoPriceBaht)} บาท`
      )
      .join(", ");
    const detailPart = itemSpoken
      ? ` เมนูร่วมรายการ: ${itemSpoken}`
      : promo.description
        ? ` ${promo.description}`
        : "";
    const spokenAnswer = `ตอนนี้มีแคมเปญ ${promo.title}${datePart}${detailPart} ค่ะ`.slice(0, 420);

    const keywords = Array.from(
      new Set(
        [
          "โปรโมชัน",
          "โปรโมชั่น",
          "โปร",
          "ลดราคา",
          "ราคาพิเศษ",
          "แคมเปญ",
          promo.title,
          promo.badgeText ?? "",
          promo.subtitle ?? "",
          ...promo.items.flatMap((i) => [
            i.productName,
            ...(masks.get(i.productId)?.aliases ?? []),
          ]),
        ]
          .flatMap((s) => s.toLowerCase().split(/[\s,/+-]+/))
          .filter((t) => t.length >= 2)
      )
    ).slice(0, 20);

    return {
      id: `promo:${promo.id}`,
      category: "PROMO" as const,
      question: `โปรโมชัน ${promo.title}`,
      keywords,
      spokenAnswer,
      source: "PROMO" as const,
    };
  });
}
