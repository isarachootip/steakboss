import { describe, expect, it } from "vitest";
import { buildCatalogChatReply } from "@/domain/chatbot-catalog-reply";
import {
  buildLivePromoGreetingHint,
  buildPromotionPromptSummary,
  pickPromotionFirstSamples,
} from "@/domain/promotion-recommendation";
import type { PromotionDto } from "@/domain/promotion-types";
import { buildJessyBrowsingReply } from "@/services/jessy-order-replies";

const SAMPLE_PROMOTIONS: PromotionDto[] = [
  {
    id: "promo-yearend",
    title: "โปรรับสิ้นปี",
    subtitle: "สั่งวันนี้ได้กินดีถึงปีใหม่",
    badgeText: "โปรโมชันพิเศษ",
    bannerTitle: null,
    description: "ลดหนัก",
    footerText: null,
    lineOrderUrl: null,
    imageUrl: "/images/promo.jpg",
    actionLabel: "คลิก",
    actionUrl: null,
    startDate: "2026-12-21T00:00:00.000Z",
    endDate: "2026-12-26T23:59:59.000Z",
    isActive: true,
    archivedAt: null,
    sortOrder: 0,
    items: [
      {
        id: "pi-1",
        productId: "p-k",
        productSlug: "pork-k",
        productName: "สเต็กหมู K แถม เกรวี่",
        productImage: "/images/k.jpg",
        regularPriceBaht: 68,
        promoPriceBaht: 49,
        sortOrder: 0,
      },
      {
        id: "pi-2",
        productId: "p-kp",
        productSlug: "pork-kp",
        productName: "สเต็กอีซี่ หมูพอร์คชอป KP หมักพริกไทยดำ",
        productImage: "/images/kp.jpg",
        regularPriceBaht: 65,
        promoPriceBaht: 55,
        sortOrder: 1,
      },
    ],
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  },
];

const SAMPLE_PRODUCTS = [
  {
    id: "p-reg",
    name: "สเต๊กเนื้อริบอาย",
    categoryName: "เนื้อวัว",
    categorySlug: "beef",
    weightGrams: 220,
    priceBaht: 185,
    wholesalePriceBaht: 155,
    bulkPriceBaht: null,
    activePromoPriceBaht: null,
    tag: "ขายดี",
    isBundle: false,
  },
  {
    id: "p-k",
    name: "สเต็กหมู K แถม เกรวี่",
    categoryName: "หมู",
    categorySlug: "pork",
    weightGrams: 160,
    priceBaht: 68,
    wholesalePriceBaht: 55,
    bulkPriceBaht: null,
    activePromoPriceBaht: 49,
    tag: "",
    isBundle: false,
  },
];

describe("Promotion-first recommendations across Voice, LINE, and Web Chat", () => {
  it("builds a concise Thai live voice greeting leading with the active promotion campaign", () => {
    const greeting = buildLivePromoGreetingHint([
      {
        id: "promo-yearend",
        title: "โปรรับสิ้นปี",
        badgeText: "โปรโมชันพิเศษ",
        subtitle: "สั่งวันนี้ได้กินดีถึงปีใหม่",
        description: "ลดหนัก",
        dateRangeText: "21 ธ.ค. – 26 ธ.ค.",
        items: [
          {
            productId: "p-k",
            productName: "สเต็กหมู K แถม เกรวี่",
            regularPriceBaht: 68,
            promoPriceBaht: 49,
          },
          {
            productId: "p-kp",
            productName: "สเต็กอีซี่ หมูพอร์คชอป KP หมักพริกไทยดำ",
            regularPriceBaht: 65,
            promoPriceBaht: 55,
          },
        ],
      },
    ]);
    expect(greeting).not.toBeNull();
    expect(greeting).toContain("โปรรับสิ้นปี");
    expect(greeting).toContain("สเต็กหมู K แถม เกรวี่");
    expect(greeting).toContain("49 บาท");
    expect(buildLivePromoGreetingHint([])).toBeNull();
  });

  it("prioritizes active promotion items ahead of regular bestsellers in Jessy LINE browsing", () => {
    const samples = pickPromotionFirstSamples(SAMPLE_PRODUCTS, SAMPLE_PROMOTIONS, 3);
    expect(samples[0]?.name).toBe("สเต็กหมู K แถม เกรวี่");
    expect(samples[0]?.promoPriceBaht).toBe(49);
    expect(samples[0]?.campaignTitle).toBe("โปรรับสิ้นปี");
    expect(samples[1]?.name).toBe("สเต็กอีซี่ หมูพอร์คชอป KP หมักพริกไทยดำ");

    const reply = buildJessyBrowsingReply({
      popularSamples: samples,
      promoCampaignTitle: "โปรรับสิ้นปี",
    });
    expect(reply.text).toContain("โปรรับสิ้นปี");
    expect(reply.text).toContain("฿49");
    expect(reply.text.indexOf("สเต็กหมู K แถม เกรวี่")).toBeLessThan(
      reply.text.indexOf("สเต๊กเนื้อริบอาย")
    );
  });

  it("leads Web Chat menu recommendations and promotion queries with active campaigns first", () => {
    const promoReply = buildCatalogChatReply("มีโปรโมชันอะไรบ้าง", SAMPLE_PRODUCTS, 10, SAMPLE_PROMOTIONS);
    expect(promoReply).not.toBeNull();
    expect(promoReply).toContain("โปรรับสิ้นปี");
    expect(promoReply).toContain("สั่งวันนี้ได้กินดีถึงปีใหม่");
    expect(promoReply).toContain("฿49");

    const menuReply = buildCatalogChatReply("แนะนำเมนูหน่อย", SAMPLE_PRODUCTS, 10, SAMPLE_PROMOTIONS);
    expect(menuReply).not.toBeNull();
    expect(menuReply).toContain("โปรรับสิ้นปี");
    expect(menuReply!.indexOf("โปรรับสิ้นปี")).toBeLessThan(menuReply!.indexOf("เมนูสเต๊กบอสส์"));

    const promptSummary = buildPromotionPromptSummary(SAMPLE_PROMOTIONS);
    expect(promptSummary).toContain("โปรรับสิ้นปี");
    expect(promptSummary).toContain("฿49");
  });
});
