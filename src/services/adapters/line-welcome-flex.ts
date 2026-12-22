import type { LineFlexBubble } from "./line-flex";
import {
  buildCategoryBubble,
  toAbsoluteHttpsImage,
  type FlexCategoryItem,
} from "./line-catalog-flex";

const LINE_MAX_CAROUSEL_BUBBLES = 12;

export interface PromoLeadSummary {
  title: string;
  subtitle?: string | null;
  badgeText?: string | null;
  imageUrl: string;
  campaignCount: number;
  itemCount: number;
}

export function buildPromoLeadBubble(
  promo: PromoLeadSummary,
  baseUrl: string
): Record<string, unknown> {
  const cleanBase = baseUrl.replace(/\/$/, "");
  const badgeLabel = (promo.badgeText?.trim() || "🔥 โปรโมชันพิเศษ").slice(0, 40);
  const summaryLine = promo.subtitle?.trim()
    ? promo.subtitle.trim().slice(0, 80)
    : promo.itemCount > 0
      ? `${promo.itemCount} เมนูราคาพิเศษ · ${promo.campaignCount} แคมเปญ`
      : `${promo.campaignCount} แคมเปญพิเศษวันนี้`;

  return {
    type: "bubble",
    size: "kilo",
    hero: {
      type: "image",
      url: toAbsoluteHttpsImage(promo.imageUrl, cleanBase),
      size: "full",
      aspectRatio: "4:3",
      aspectMode: "cover",
    },
    body: {
      type: "box",
      layout: "vertical",
      spacing: "xs",
      contents: [
        {
          type: "text",
          text: badgeLabel,
          weight: "bold",
          size: "xs",
          color: "#dc2626",
          wrap: true,
        },
        {
          type: "text",
          text: promo.title.slice(0, 60),
          weight: "bold",
          size: "md",
          wrap: true,
        },
        {
          type: "text",
          text: summaryLine,
          size: "xs",
          color: "#b45309",
          weight: "bold",
          wrap: true,
        },
      ],
    },
    footer: {
      type: "box",
      layout: "vertical",
      spacing: "xs",
      contents: [
        {
          type: "button",
          style: "primary",
          color: "#c99e2e",
          height: "sm",
          action: { type: "message", label: "ดูโปรโมชัน", text: "โปรโมชั่น" },
        },
        {
          type: "button",
          style: "secondary",
          height: "sm",
          action: {
            type: "uri",
            label: "สั่งซื้อเลย",
            uri: `${cleanBase}/liff?next=${encodeURIComponent("/promotions")}`,
          },
        },
      ],
    },
  };
}

export function buildPromoAndCategoryCarouselFlex(params: {
  categories: readonly FlexCategoryItem[];
  promoLead: PromoLeadSummary | null;
  baseUrl: string;
}): LineFlexBubble {
  const cleanBase = params.baseUrl.replace(/\/$/, "");
  const bubbles: Array<Record<string, unknown>> = [];

  if (params.promoLead) {
    bubbles.push(buildPromoLeadBubble(params.promoLead, cleanBase));
  }

  const remainingSlots = Math.max(0, LINE_MAX_CAROUSEL_BUBBLES - bubbles.length);
  for (const cat of params.categories.slice(0, remainingSlots)) {
    bubbles.push(buildCategoryBubble(cat, cleanBase));
  }

  return {
    type: "flex",
    altText: params.promoLead
      ? "โปรโมชันพิเศษและเมนูสเต็กบอสส์ — เลือกดูได้เลย"
      : "เมนูสเต็กบอสส์ — เลือกหมวดหมู่ที่ต้องการสั่งซื้อ",
    contents: { type: "carousel", contents: bubbles },
  };
}
