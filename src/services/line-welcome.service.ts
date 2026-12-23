import type { PromotionDto } from "@/domain/promotion-types";
import { listCatalogProducts } from "./product.service";
import { listPublicPromotions } from "./promotion.service";
import {
  buildSteakbossQuickReply,
  type LineMessagePayload,
} from "./adapters/line-flex";
import type { FlexCategoryItem } from "./adapters/line-catalog-flex";
import {
  buildPromoAndCategoryCarouselFlex,
  type PromoLeadSummary,
} from "./adapters/line-welcome-flex";

export const LINE_WELCOME_TEXT =
  "สวัสดีค่ะ น้อง Jessy ยินดีต้อนรับสู่ STEAKBOSS DC 🥩\nเลือกดูโปรโมชันหรือหมวดเมนูสเต๊กด้านล่างได้เลยนะคะ หรือส่งเสียง/พิมพ์สั่งกับน้อง Jessy ได้เลยค่ะ 👇";

export interface LineWelcomeReply {
  text: string;
  flexMessages: LineMessagePayload[];
}

export interface LineWelcomeDeps {
  listProducts?: typeof listCatalogProducts;
  listPromotions?: () => Promise<PromotionDto[]>;
}

export function resolvePromoLeadSummary(
  campaigns: readonly PromotionDto[],
  products: readonly Awaited<ReturnType<typeof listCatalogProducts>>[number][] = []
): PromoLeadSummary | null {
  const lead = campaigns[0];
  if (lead) {
    const itemCount = campaigns.reduce((sum, c) => sum + c.items.length, 0);
    return {
      title: lead.title,
      subtitle: lead.subtitle,
      badgeText: lead.badgeText,
      imageUrl: lead.imageUrl,
      campaignCount: campaigns.length,
      itemCount,
    };
  }

  const discounted = products.filter(
    (p) => p.isOnPromotion && p.activePromoPriceBaht !== null
  );
  const topDeal = discounted[0];
  if (!topDeal || topDeal.activePromoPriceBaht === null) return null;

  const regular = Math.round(topDeal.priceBaht);
  const promoPrice = Math.round(topDeal.activePromoPriceBaht);
  const extraCount = discounted.length > 1 ? ` · รวม ${discounted.length} เมนูลดราคา` : "";
  return {
    title: topDeal.name,
    subtitle: `ลดพิเศษ จาก ฿${regular} เหลือ ฿${promoPrice}${extraCount}`,
    badgeText: "🔥 สินค้าลดราคาพิเศษ",
    imageUrl: topDeal.platedImgUrl,
    campaignCount: 0,
    itemCount: discounted.length,
  };
}

export function summarizeLineCategories(
  products: Awaited<ReturnType<typeof listCatalogProducts>>
): FlexCategoryItem[] {
  const byCat = new Map<string, FlexCategoryItem>();
  for (const p of products) {
    const entry = byCat.get(p.categorySlug);
    if (entry) {
      entry.count += 1;
    } else {
      byCat.set(p.categorySlug, {
        name: p.categoryName,
        count: 1,
        imageUrl: p.platedImgUrl,
      });
    }
  }
  return Array.from(byCat.values());
}

export async function buildLineWelcomePayload(
  baseUrl: string,
  deps?: LineWelcomeDeps
): Promise<LineWelcomeReply> {
  const cleanBase = baseUrl.replace(/\/$/, "");
  const quickReply = buildSteakbossQuickReply(cleanBase);
  const loadProducts = deps?.listProducts ?? listCatalogProducts;
  const loadPromotions = deps?.listPromotions ?? listPublicPromotions;

  try {
    const [products, campaigns] = await Promise.all([
      loadProducts(),
      loadPromotions().catch((err) => {
        console.error("[LINE_WELCOME] listPublicPromotions failed:", err);
        return [] as PromotionDto[];
      }),
    ]);
    const categories = summarizeLineCategories(products);
    const promoLead = resolvePromoLeadSummary(campaigns, products);
    if (categories.length === 0 && !promoLead) {
      return {
        text: LINE_WELCOME_TEXT,
        flexMessages: [{ type: "text", text: LINE_WELCOME_TEXT, quickReply }],
      };
    }
    const carousel = buildPromoAndCategoryCarouselFlex({
      categories,
      promoLead,
      baseUrl: cleanBase,
    });
    return {
      text: LINE_WELCOME_TEXT,
      flexMessages: [
        { type: "text", text: LINE_WELCOME_TEXT },
        { ...carousel, quickReply },
      ],
    };
  } catch {
    return {
      text: LINE_WELCOME_TEXT,
      flexMessages: [{ type: "text", text: LINE_WELCOME_TEXT, quickReply }],
    };
  }
}
