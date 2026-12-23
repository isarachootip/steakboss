import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import type { PromotionDto } from "@/domain/promotion-types";
import type { EnrichedProduct } from "@/services/product-mapper";
import {
  buildPromoAndCategoryCarouselFlex,
  buildPromoLeadBubble,
  type PromoLeadSummary,
} from "@/services/adapters/line-welcome-flex";
import {
  buildLineMenuFlexIfMatched,
  buildLineWelcomePayload,
} from "@/services/chatbot-line-menu";
import { POST as lineWebhookPost } from "@/app/api/webhooks/line/route";

const BASE_URL = "https://steakboss.odmfood.online";

function extractCarouselBubbles(
  contents: Record<string, unknown>
): Array<Record<string, unknown>> {
  const raw = contents.contents;
  return Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : [];
}

const SAMPLE_PRODUCTS = [
  {
    id: "p1",
    slug: "pork-chop-kp",
    name: "สเต็กหมูพอร์คช้อป KP",
    categorySlug: "pork",
    categoryName: "สเต๊กหมู",
    platedImgUrl: "/images/products/kp-plated.jpg",
    priceBaht: 56,
    wholesalePriceBaht: 45,
    weightGrams: 150,
  },
  {
    id: "p2",
    slug: "chicken-spicy",
    name: "สเต๊กไก่สไปซี่",
    categorySlug: "chicken",
    categoryName: "สเต๊กไก่",
    platedImgUrl: "/images/products/kp-plated.jpg",
    priceBaht: 42,
    wholesalePriceBaht: 35,
    weightGrams: 140,
  },
] as unknown as EnrichedProduct[];

const SAMPLE_PROMO: PromotionDto = {
  id: "promo-1",
  title: "สเต๊กหมูพอร์คช้อป KP ลดพิเศษ",
  subtitle: "จาก 56 บาท เหลือเพียง 40 บาท",
  badgeText: "🔥 โปรเด็ดประจำสัปดาห์",
  bannerTitle: null,
  description: null,
  footerText: null,
  lineOrderUrl: null,
  imageUrl: "/images/products/kp-plated.jpg",
  actionLabel: "สั่งซื้อเลย",
  actionUrl: null,
  startDate: null,
  endDate: null,
  isActive: true,
  archivedAt: null,
  sortOrder: 0,
  items: [
    {
      id: "pi-1",
      productId: "p1",
      productSlug: "pork-chop-kp",
      productName: "สเต๊กหมูพอร์คช้อป KP",
      productImage: "/images/products/kp-plated.jpg",
      regularPriceBaht: 56,
      promoPriceBaht: 40,
      sortOrder: 0,
    },
  ],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe("LINE upfront welcome & promo-first category carousel", () => {
  it("puts the active promotion bubble first and caps total carousel bubbles at 12", () => {
    const promoLead: PromoLeadSummary = {
      title: SAMPLE_PROMO.title,
      subtitle: SAMPLE_PROMO.subtitle,
      badgeText: SAMPLE_PROMO.badgeText,
      imageUrl: SAMPLE_PROMO.imageUrl,
      campaignCount: 2,
      itemCount: 5,
    };
    const manyCategories = Array.from({ length: 15 }, (_, idx) => ({
      name: `หมวดที่ ${idx + 1}`,
      count: 3,
      imageUrl: "/images/products/kp-plated.jpg",
    }));

    const carousel = buildPromoAndCategoryCarouselFlex({
      categories: manyCategories,
      promoLead,
      baseUrl: BASE_URL,
    });
    const bubbles = extractCarouselBubbles(carousel.contents);

    expect(carousel.type).toBe("flex");
    expect(bubbles).toHaveLength(12);
    const firstJson = JSON.stringify(bubbles[0]);
    expect(firstJson).toContain("โปรเด็ดประจำสัปดาห์");
    expect(firstJson).toContain("สเต๊กหมูพอร์คช้อป KP ลดพิเศษ");
    expect(firstJson).toContain("ดูโปรโมชัน");
    expect(firstJson).toContain('"text":"โปรโมชั่น"');
    expect(firstJson).toContain(`${BASE_URL}/liff?next=%2Fpromotions`);
    expect(JSON.stringify(bubbles[1])).toContain("ดูเมนู หมวดที่ 1");
  });

  it("skips the promotion bubble when promoLead is null and shows categories directly", () => {
    const carousel = buildPromoAndCategoryCarouselFlex({
      categories: [
        { name: "หมู", count: 8, imageUrl: "/images/products/kp-plated.jpg" },
        { name: "ไก่", count: 6, imageUrl: "/images/products/kp-plated.jpg" },
      ],
      promoLead: null,
      baseUrl: BASE_URL,
    });
    const bubbles = extractCarouselBubbles(carousel.contents);

    expect(bubbles).toHaveLength(2);
    expect(JSON.stringify(bubbles[0])).toContain("ดูเมนู หมู");
    expect(JSON.stringify(bubbles[0])).not.toContain("ดูโปรโมชัน");
  });

  it("normalizes relative hero image paths on promo lead bubble to HTTPS", () => {
    const bubble = buildPromoLeadBubble(
      {
        title: "โปรเปิดตัว",
        imageUrl: "/uploads/promo-banner.jpg",
        campaignCount: 1,
        itemCount: 2,
      },
      BASE_URL
    );
    expect(JSON.stringify(bubble)).toContain(`${BASE_URL}/uploads/promo-banner.jpg`);
  });

  it("returns 2 messages (greeting text + promo-first carousel + quickReply) on welcome and greeting", async () => {
    const deps = {
      listProducts: async () => SAMPLE_PRODUCTS,
      listPromotions: async () => [SAMPLE_PROMO],
    };

    const welcome = await buildLineWelcomePayload(BASE_URL, deps);
    expect(welcome.flexMessages).toHaveLength(2);
    expect(welcome.flexMessages?.[0]?.type).toBe("text");
    expect(welcome.flexMessages?.[1]?.type).toBe("flex");
    const lastMsg = welcome.flexMessages?.[1];
    expect(lastMsg?.quickReply?.items.length).toBeGreaterThanOrEqual(5);
    if (lastMsg?.type === "flex") {
      const bubbles = extractCarouselBubbles(lastMsg.contents);
      expect(bubbles).toHaveLength(3);
      expect(JSON.stringify(bubbles[0])).toContain(SAMPLE_PROMO.title);
      expect(JSON.stringify(bubbles[1])).toContain("ดูเมนู สเต๊กหมู");
    }

    const greetingReply = await buildLineMenuFlexIfMatched("สวัสดี", "LINE", deps);
    expect(greetingReply?.flexMessages).toHaveLength(2);
    expect(greetingReply?.flexMessages?.[1]?.type).toBe("flex");

    const menuReply = await buildLineMenuFlexIfMatched("ดูเมนู", "LINE", deps);
    expect(menuReply?.flexMessages).toHaveLength(1);
    if (menuReply?.flexMessages?.[0]?.type === "flex") {
      const bubbles = extractCarouselBubbles(menuReply.flexMessages[0].contents);
      expect(bubbles).toHaveLength(3);
      expect(JSON.stringify(bubbles[0])).toContain(SAMPLE_PROMO.title);
    }
  });

  it("skips promo bubble when no promotions exist and falls back cleanly on loader error", async () => {
    const noPromoWelcome = await buildLineWelcomePayload(BASE_URL, {
      listProducts: async () => SAMPLE_PRODUCTS,
      listPromotions: async () => [],
    });
    expect(noPromoWelcome.flexMessages).toHaveLength(2);
    const second = noPromoWelcome.flexMessages?.[1];
    if (second?.type === "flex") {
      const bubbles = extractCarouselBubbles(second.contents);
      expect(bubbles).toHaveLength(2);
      expect(JSON.stringify(bubbles[0])).not.toContain("ดูโปรโมชัน");
      expect(JSON.stringify(bubbles[0])).toContain("ดูเมนู สเต๊กหมู");
    }

    const fallbackWelcome = await buildLineWelcomePayload(BASE_URL, {
      listProducts: async () => {
        throw new Error("Simulated DB outage");
      },
      listPromotions: async () => [],
    });
    expect(fallbackWelcome.flexMessages).toHaveLength(1);
    expect(fallbackWelcome.flexMessages?.[0]?.type).toBe("text");
    expect(fallbackWelcome.flexMessages?.[0]?.quickReply?.items.length).toBeGreaterThanOrEqual(5);
  });

  it("falls back to discounted products (isOnPromotion) when no Promotion campaign rows exist", async () => {
    const discountedCatalog = [
      {
        ...SAMPLE_PRODUCTS[0]!,
        isOnPromotion: true,
        activePromoPriceBaht: 40,
      },
      SAMPLE_PRODUCTS[1]!,
    ] as unknown as EnrichedProduct[];

    const welcome = await buildLineWelcomePayload(BASE_URL, {
      listProducts: async () => discountedCatalog,
      listPromotions: async () => [],
    });
    expect(welcome.flexMessages).toHaveLength(2);
    const carousel = welcome.flexMessages?.[1];
    expect(carousel?.type).toBe("flex");
    if (carousel?.type === "flex") {
      const bubbles = extractCarouselBubbles(carousel.contents);
      expect(bubbles).toHaveLength(3);
      const firstJson = JSON.stringify(bubbles[0]);
      expect(firstJson).toContain("สเต็กหมูพอร์คช้อป KP");
      expect(firstJson).toContain("฿40");
      expect(firstJson).toContain("ดูโปรโมชัน");
      expect(firstJson).toContain(`${BASE_URL}/liff?next=%2Fpromotions`);
    }
  });

  it("matches recommendation and bare order triggers to return Promo-first Carousel", async () => {
    const deps = {
      listProducts: async () => SAMPLE_PRODUCTS,
      listPromotions: async () => [SAMPLE_PROMO],
    };

    for (const phrase of ["แนะนำ", "เมนูแนะนำ", "สินค้าแนะนำ", "หน้าแรก", "สั่งซื้อ", "สั่งสินค้า"]) {
      const reply = await buildLineMenuFlexIfMatched(phrase, "LINE", deps);
      expect(reply, `Expected carousel match for "${phrase}"`).not.toBeNull();
      expect(reply?.flexMessages?.[0]?.type).toBe("flex");
      if (reply?.flexMessages?.[0]?.type === "flex") {
        const bubbles = extractCarouselBubbles(reply.flexMessages[0].contents);
        expect(bubbles[0] && JSON.stringify(bubbles[0])).toContain(SAMPLE_PROMO.title);
      }
    }
  });

  it("handles LINE follow webhook event cleanly and returns FOLLOW mode", async () => {
    const rawBody = JSON.stringify({
      events: [
        {
          type: "follow",
          replyToken: "test-follow-reply-token",
          source: { userId: `U_FOLLOW_${Date.now()}`, type: "user" },
        },
      ],
    });
    const secret = process.env.LINE_CHANNEL_SECRET || "";
    const sig = secret
      ? crypto.createHmac("sha256", secret).update(rawBody).digest("base64")
      : "";

    const req = new Request("http://localhost:3000/api/webhooks/line", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sig ? { "x-line-signature": sig } : {}),
      },
      body: rawBody,
    });
    const res = await lineWebhookPost(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      replies: Array<{ mode: string; reply: string }>;
    };
    expect(json.ok).toBe(true);
    expect(json.replies[0]?.mode).toBe("FOLLOW");
    expect(json.replies[0]?.reply).toContain("Jessy");
  });
});
