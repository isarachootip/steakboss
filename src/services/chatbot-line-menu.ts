import { db } from "@/lib/db";
import { buildLineFlexCarouselMessage } from "@/domain/line-promotion-builder";
import type { PromotionDto } from "@/domain/promotion-types";
import { listCatalogProducts } from "./product.service";
import { listDiscountedProducts, listPublicPromotions } from "./promotion.service";
import { getStoreSettings } from "./settings.service";
import { formatBaht } from "@/lib/format";
import {
  buildSteakbossQuickReply,
  type LineMessagePayload,
} from "./adapters/line-flex";
import { buildProductCarouselFlex } from "./adapters/line-catalog-flex";
import { buildPromoAndCategoryCarouselFlex } from "./adapters/line-welcome-flex";
import {
  buildLineWelcomePayload,
  resolvePromoLeadSummary,
  summarizeLineCategories,
  type LineWelcomeDeps,
} from "./line-welcome.service";

export { buildLineWelcomePayload, type LineWelcomeDeps };

const MENU_TRIGGER_REGEX =
  /^(ดูเมนู(\s+.+)?|เมนู|เปิดเมนู|สั่งซื้อ|สั่งสินค้า|แนะนำ|เมนูแนะนำ|สินค้าแนะนำ|หน้าแรก|มีอะไรแนะนำ)$/i;
const GREETING_REGEX = /^(สวัสดี|หวัดดี|ดีครับ|ดีค่ะ|ทัก|เริ่ม|hi\b|hello\b|start\b)/i;
const PROMO_REGEX = /โปรโมชั่น|โปรโมชัน|ส่วนลด|คูปอง|promo/i;

export interface LineMenuReply {
  text: string;
  flexMessages?: LineMessagePayload[];
}

export async function buildLineMenuFlexIfMatched(
  text: string,
  channel: "WEB" | "LINE",
  deps?: LineWelcomeDeps
): Promise<LineMenuReply | null> {
  if (channel !== "LINE") return null;

  const clean = text.trim();
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "https://steakboss.odmfood.online"
  ).replace(/\/$/, "");
  const quickReply = buildSteakbossQuickReply(baseUrl);

  if (GREETING_REGEX.test(clean)) {
    return buildLineWelcomePayload(baseUrl, deps);
  }

  if (PROMO_REGEX.test(clean)) {
    const loadPromotions = deps?.listPromotions ?? listPublicPromotions;
    const [settings, coupons, campaigns, discounted] = await Promise.all([
      getStoreSettings(),
      db.coupon.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "desc" },
        take: 3,
      }),
      loadPromotions().catch((err) => {
        console.error("[LINE_PROMO] listPublicPromotions failed:", err);
        return [] as PromotionDto[];
      }),
      listDiscountedProducts().catch(() => []),
    ]);
    const couponLines = coupons.map((c) => {
      const desc =
        c.type === "FREE_SHIP"
          ? "ส่งฟรี"
          : c.type === "PERCENT"
            ? `ลด ${c.value}%`
            : `ลด ${formatBaht(c.value)}`;
      const minText = c.minSubtotal > 0 ? ` (ขั้นต่ำ ${formatBaht(c.minSubtotal)})` : "";
      return `• โค้ด ${c.code}: ${desc}${minText}`;
    });
    const campaignLines =
      campaigns.length > 0
        ? campaigns.slice(0, 3).map((p) => `• 🔥 ${p.title}`)
        : discounted
            .slice(0, 3)
            .map(
              (p) =>
                `• 🔥 ${p.name} พิเศษ ${formatBaht(Math.round(p.activePromoPriceBaht ?? p.priceBaht))} (ปกติ ${formatBaht(Math.round(p.priceBaht))})`
            );
    const promoText = [
      "🎁 โปรโมชั่น SteakBoss ปัจจุบันจากน้อง Jessy ค่ะ:",
      ...campaignLines,
      `• สั่งคละครบ ${settings.wholesaleMinPacks} แพ็ค รับราคาส่งอัตโนมัติ`,
      `• ซื้อครบ ${formatBaht(settings.freeShipThreshold)} ส่งรถเย็นฟรี!`,
      ...couponLines,
      `ดูโปรทั้งหมด: ${baseUrl}/promotions 👇`,
    ].join("\n");

    const flexMessages: LineMessagePayload[] = [
      { type: "text", text: promoText, quickReply },
    ];
    if (campaigns.length > 0 && baseUrl.startsWith("https://")) {
      const built = buildLineFlexCarouselMessage(
        campaigns.slice(0, 10),
        baseUrl,
        "โปรโมชันพิเศษ SteakBoss"
      );
      if (built.ok && built.message.type === "flex") {
        flexMessages.push({
          type: "flex",
          altText: built.message.altText,
          contents: built.message.contents as unknown as Record<string, unknown>,
          quickReply,
        });
      }
    }
    return { text: promoText, flexMessages };
  }

  if (!MENU_TRIGGER_REGEX.test(clean)) return null;

  const loadProducts = deps?.listProducts ?? listCatalogProducts;
  const loadPromotions = deps?.listPromotions ?? listPublicPromotions;
  const [products, campaigns] = await Promise.all([
    loadProducts(),
    loadPromotions().catch((err) => {
      console.error("[LINE_MENU] listPublicPromotions failed:", err);
      return [] as PromotionDto[];
    }),
  ]);
  const catMatch = clean.match(/^ดูเมนู\s+(.+)$/i);

  if (catMatch?.[1]) {
    const queryCat = catMatch[1].trim().toLowerCase();
    const matched = products.filter(
      (p) =>
        p.categoryName.toLowerCase().includes(queryCat) ||
        p.categorySlug.toLowerCase().includes(queryCat)
    );
    if (matched.length > 0) {
      const catName = matched[0]!.categoryName;
      const flex = buildProductCarouselFlex(catName, matched, baseUrl);
      return {
        text: `น้อง Jessy รวมเมนูหมวด ${catName} (${matched.length} รายการ) มาให้แล้วค่ะ สั่งด้วยเสียงหรือกดเลือกได้เลยนะคะ: ${baseUrl}/liff`,
        flexMessages: [{ ...flex, quickReply }],
      };
    }
  }

  const carousel = buildPromoAndCategoryCarouselFlex({
    categories: summarizeLineCategories(products),
    promoLead: resolvePromoLeadSummary(campaigns, products),
    baseUrl,
  });
  return {
    text: `เลือกโปรโมชันหรือหมวดเมนูสเต๊กบอสส์ หรือส่งเสียงสั่งกับน้อง Jessy ได้เลยนะคะ ดูทั้งหมดที่ ${baseUrl}/liff`,
    flexMessages: [{ ...carousel, quickReply }],
  };
}
