import { appendPromotionIdToActionUrl } from "./campaign-pricing";
import type {
  LineBuildResult,
  LineFlexBubble,
  LineFlexTextNode,
  LineImageCarouselColumn,
  LinePromotionCardInput,
  LinePromotionFormat,
  LineUriAction,
} from "./line-promotion-types";

export type {
  LineBuildResult,
  LineFlexBubble,
  LineFlexCarouselMessage,
  LineImageCarouselColumn,
  LineImageCarouselMessage,
  LinePromotionCardInput,
  LinePromotionFormat,
  LinePromotionMessage,
  LineUriAction,
} from "./line-promotion-types";

export const LINE_IMAGE_CAROUSEL_MAX = 10;
export const LINE_FLEX_CAROUSEL_MAX = 12;
export const LINE_IMAGE_CAROUSEL_LABEL_MAX = 12;

function resolveHttpsUrl(
  url: string | null | undefined,
  baseUrl: string,
  fallbackPath = "/promotions"
): string | null {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  const trimmed = (url ?? "").trim();
  const full = trimmed
    ? /^https?:\/\//i.test(trimmed)
      ? trimmed
      : cleanBase
        ? `${cleanBase}${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`
        : ""
    : cleanBase
      ? `${cleanBase}${fallbackPath}`
      : "";

  return full.startsWith("https://") ? full : null;
}

function truncateLabel(label: string, maxLen: number): string {
  return Array.from(label.trim() || "คลิก").slice(0, maxLen).join("");
}

function formatDateRange(start: Date | string | null, end: Date | string | null): string | null {
  const fmt = (val: Date | string | null): string | null => {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" });
  };
  const s = fmt(start);
  const e = fmt(end);
  if (s && e) return `${s} - ${e}`;
  if (s) return `เริ่ม ${s}`;
  if (e) return `ถึง ${e}`;
  return null;
}

function resolveCardUrls(
  promo: LinePromotionCardInput,
  baseUrl: string
): { ok: true; imageUrl: string; uri: string } | { ok: false; error: string } {
  const imageUrl = resolveHttpsUrl(promo.imageUrl, baseUrl);
  if (!imageUrl) {
    return { ok: false, error: `รูปภาพของ "${promo.title}" ต้องเป็นลิงก์ https:// ที่เข้าถึงได้จากภายนอก` };
  }
  const enriched = promo.actionUrl ? appendPromotionIdToActionUrl(promo.actionUrl, promo.id) : null;
  const uri = resolveHttpsUrl(enriched, baseUrl, `/promotions/${promo.id}`);
  if (!uri) {
    return { ok: false, error: `ลิงก์ปลายทางของ "${promo.title}" ต้องขึ้นต้นด้วย https://` };
  }
  return { ok: true, imageUrl, uri };
}

export function buildLineImageCarouselMessage(
  promotions: readonly LinePromotionCardInput[],
  baseUrl: string,
  altText = "โปรโมชันพิเศษ SteakBoss สำหรับคุณ"
): LineBuildResult {
  if (promotions.length === 0) {
    return { ok: false, error: "กรุณาเลือกโปรโมชันอย่างน้อย 1 รายการ" };
  }
  if (promotions.length > LINE_IMAGE_CAROUSEL_MAX) {
    return { ok: false, error: `Image Carousel ส่งได้สูงสุด ${LINE_IMAGE_CAROUSEL_MAX} การ์ด` };
  }

  const columns: LineImageCarouselColumn[] = [];
  for (const promo of promotions) {
    const resolved = resolveCardUrls(promo, baseUrl);
    if (!resolved.ok) return resolved;
    columns.push({
      imageUrl: resolved.imageUrl,
      action: {
        type: "uri",
        label: truncateLabel(promo.actionLabel, LINE_IMAGE_CAROUSEL_LABEL_MAX),
        uri: resolved.uri,
      },
    });
  }

  return {
    ok: true,
    message: {
      type: "template",
      altText: truncateLabel(altText, 400),
      template: { type: "image_carousel", columns },
    },
  };
}

function buildFlexBodyContents(promo: LinePromotionCardInput): LineFlexTextNode[] {
  const contents: LineFlexTextNode[] = [];
  if (promo.badgeText) {
    contents.push({ type: "text", text: promo.badgeText, size: "xs", weight: "bold", color: "#DC2626" });
  }
  contents.push({ type: "text", text: promo.title, weight: "bold", size: "md", wrap: true, maxLines: 2 });
  if (promo.subtitle) {
    contents.push({ type: "text", text: promo.subtitle, size: "sm", color: "#334155", wrap: true, maxLines: 2 });
  }
  if (promo.description) {
    contents.push({ type: "text", text: promo.description, size: "xs", color: "#64748B", wrap: true, maxLines: 3 });
  }
  const period = formatDateRange(promo.startDate, promo.endDate);
  if (period) {
    contents.push({ type: "text", text: `ระยะเวลา: ${period}`, size: "xs", color: "#94A3B8", margin: "sm" });
  }
  return contents;
}

export function buildLineFlexCarouselMessage(
  promotions: readonly LinePromotionCardInput[],
  baseUrl: string,
  altText = "โปรโมชันพิเศษ SteakBoss สำหรับคุณ"
): LineBuildResult {
  if (promotions.length === 0) {
    return { ok: false, error: "กรุณาเลือกโปรโมชันอย่างน้อย 1 รายการ" };
  }
  if (promotions.length > LINE_FLEX_CAROUSEL_MAX) {
    return { ok: false, error: `Flex Carousel ส่งได้สูงสุด ${LINE_FLEX_CAROUSEL_MAX} การ์ด` };
  }

  const bubbles: LineFlexBubble[] = [];
  for (const promo of promotions) {
    const resolved = resolveCardUrls(promo, baseUrl);
    if (!resolved.ok) return resolved;

    const action: LineUriAction = {
      type: "uri",
      label: truncateLabel(promo.actionLabel, 20),
      uri: resolved.uri,
    };

    bubbles.push({
      type: "bubble",
      size: "kilo",
      hero: { type: "image", url: resolved.imageUrl, size: "full", aspectRatio: "1:1", aspectMode: "cover", action },
      body: { type: "box", layout: "vertical", spacing: "sm", contents: buildFlexBodyContents(promo) },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [{ type: "button", style: "primary", height: "sm", color: "#D97706", action }],
      },
    });
  }

  return {
    ok: true,
    message: {
      type: "flex",
      altText: truncateLabel(altText, 400),
      contents: { type: "carousel", contents: bubbles },
    },
  };
}

export function buildLinePromotionMessage(
  format: LinePromotionFormat,
  promotions: readonly LinePromotionCardInput[],
  baseUrl: string,
  altText?: string
): LineBuildResult {
  return format === "flex_carousel"
    ? buildLineFlexCarouselMessage(promotions, baseUrl, altText)
    : buildLineImageCarouselMessage(promotions, baseUrl, altText);
}
