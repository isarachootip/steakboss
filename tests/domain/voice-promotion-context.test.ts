import { describe, expect, it } from "vitest";
import { searchAiCatalog } from "@/domain/ai-catalog-context";
import { buildJessyLiveSystemInstruction } from "@/domain/jessy-live-config";
import { searchVoiceKm } from "@/domain/voice-km-search";
import {
  applyVoiceMaskToCatalog,
  type VoiceMaskOverlay,
} from "@/domain/voice-menu-mask";
import {
  buildLivePromotionSummaries,
  buildVoiceKmFromPromotions,
  formatActivePromotionsForLivePrompt,
} from "@/domain/voice-promotion-context";
import type { PromotionDto } from "@/domain/promotion-types";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

const ACTIVE_PROMOTIONS: PromotionDto[] = [
  {
    id: "promo-yearend",
    title: "โปรรับสิ้นปี",
    subtitle: "ลดพิเศษส่งท้ายปี",
    badgeText: "โปรโมชันพิเศษ",
    bannerTitle: null,
    description: "ลดราคาสเต๊กหมู K แถมเกรวี่ เฉพาะช่วงสิ้นปี",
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
        productId: "p-promo-only",
        productSlug: "pork-k-gravy",
        productName: "สเต๊กหมู K แถม เกรวี่",
        productImage: "/images/pork-k.jpg",
        regularPriceBaht: 68,
        promoPriceBaht: 49,
        sortOrder: 0,
      },
    ],
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  },
];

const RAW_CATALOG: LiveCatalogItem[] = [
  {
    id: "p-promo-only",
    slug: "pork-k-gravy",
    name: "สเต๊กหมู K แถม เกรวี่",
    categoryName: "หมู",
    priceBaht: 68,
    wholesalePriceBaht: 55,
    activePromoPriceBaht: 49,
    weightGrams: 160,
    platedImgUrl: "/images/pork-k.jpg",
  },
  {
    id: "p-standalone-promo",
    slug: "chicken-promo",
    name: "สเต๊กไก่สไปซี่",
    categoryName: "ไก่",
    priceBaht: 79,
    wholesalePriceBaht: 65,
    activePromoPriceBaht: 59,
    weightGrams: 180,
    platedImgUrl: "/images/chick.jpg",
  },
  {
    id: "p-masked-only",
    slug: "pork-chop",
    name: "สเต๊กหมูพอร์คชอป PREMIUM 320g",
    categoryName: "หมู",
    priceBaht: 144,
    wholesalePriceBaht: 115,
    activePromoPriceBaht: null,
    weightGrams: 320,
    platedImgUrl: "/images/pork.jpg",
  },
  {
    id: "p-masked-hidden",
    slug: "foam-box",
    name: "กล่องโฟม",
    categoryName: "อื่นๆ",
    priceBaht: 35,
    wholesalePriceBaht: 35,
    activePromoPriceBaht: null,
    weightGrams: 0,
    platedImgUrl: "/images/box.jpg",
  },
  {
    id: "p-unrecorded",
    slug: "sausage-unrecorded",
    name: "ไส้กรอกไม่ได้บันทึก KM",
    categoryName: "อาหารพร้อมทาน",
    priceBaht: 90,
    wholesalePriceBaht: 75,
    activePromoPriceBaht: null,
    weightGrams: 200,
    platedImgUrl: "/images/sausage.jpg",
  },
];

describe("voice-promotion-context & strict Promotion+KM catalog filtering", () => {
  it("strictly includes only active promotion items and saved visible Voice Menu Mask items", () => {
    const masks = new Map<string, VoiceMaskOverlay>([
      [
        "p-masked-only",
        {
          voiceName: "พอร์คชอปพรีเมียม",
          aliases: ["พ๊อคช๊อป"],
          voiceNote: "เนื้อนุ่ม แถมเกรวี่",
          isVisible: true,
          isPinned: false,
          sortOrder: 5,
        },
      ],
      [
        "p-masked-hidden",
        {
          voiceName: "กล่องโฟม",
          aliases: [],
          voiceNote: "",
          isVisible: false,
          isPinned: false,
          sortOrder: 99,
        },
      ],
    ]);

    const scoped = applyVoiceMaskToCatalog(RAW_CATALOG, masks, {
      activePromotions: ACTIVE_PROMOTIONS,
      onlyPromotionOrMasked: true,
    });

    expect(scoped.map((item) => item.id)).toEqual([
      "p-promo-only",
      "p-standalone-promo",
      "p-masked-only",
    ]);
    expect(scoped.find((i) => i.id === "p-promo-only")?.promoCampaignTitles).toEqual([
      "โปรรับสิ้นปี",
    ]);
    expect(scoped.find((i) => i.id === "p-unrecorded")).toBeUndefined();
    expect(scoped.find((i) => i.id === "p-masked-hidden")).toBeUndefined();
  });

  it("allows searching promoted items by campaign title and promo keywords in searchAiCatalog", () => {
    const scoped = applyVoiceMaskToCatalog(RAW_CATALOG, new Map(), {
      activePromotions: ACTIVE_PROMOTIONS,
      onlyPromotionOrMasked: true,
    });

    const byTitle = searchAiCatalog(scoped, "โปรรับสิ้นปี");
    expect(byTitle[0]?.productId).toBe("p-promo-only");

    const byGenericPromo = searchAiCatalog(scoped, "โปรโมชัน ลดราคา");
    expect(byGenericPromo.map((h) => h.productId)).toContain("p-promo-only");
    expect(byGenericPromo.map((h) => h.productId)).toContain("p-standalone-promo");
  });

  it("converts active promotions into prompt summary and searchable PROMO Voice KM items", () => {
    const summaries = buildLivePromotionSummaries(ACTIVE_PROMOTIONS, new Map());
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.title).toBe("โปรรับสิ้นปี");
    expect(summaries[0]?.items[0]?.promoPriceBaht).toBe(49);

    const promptBlock = formatActivePromotionsForLivePrompt(summaries);
    expect(promptBlock).toContain("โปรรับสิ้นปี");
    expect(promptBlock).toContain("สเต๊กหมู K แถม เกรวี่");
    expect(promptBlock).toContain("฿49");

    const fullPrompt = buildJessyLiveSystemInstruction({
      catalog: RAW_CATALOG.slice(0, 1),
      activePromotions: summaries,
      wholesaleMinPacks: 10,
      bkkShipBaht: 60,
      upcShipBaht: 120,
      freeShipThreshold: 990,
      savedAddress: null,
    });
    expect(fullPrompt).toContain("โปรรับสิ้นปี");
    expect(fullPrompt).toContain("฿49");
    expect(fullPrompt).toContain("ลำดับแรก");
    expect(fullPrompt.indexOf("แคมเปญโปรโมชันที่กำลังใช้งานตอนนี้")).toBeGreaterThan(-1);
    expect(fullPrompt.indexOf("แคมเปญโปรโมชันที่กำลังใช้งานตอนนี้")).toBeLessThan(
      fullPrompt.indexOf("ข้อมูลเมนู (จาก Promotion และ Voice KM")
    );
    expect(fullPrompt).toContain("สวัสดีค่ะ น้อง Jessy สเต๊กบอสส์ค่ะ ช่วงนี้มี โปรรับสิ้นปี");
    expect(promptBlock).toContain("ลดพิเศษส่งท้ายปี");
    expect(promptBlock).toContain("ลดราคาสเต๊กหมู K แถมเกรวี่");

    const kmItems = buildVoiceKmFromPromotions(ACTIVE_PROMOTIONS, new Map());
    expect(kmItems).toHaveLength(1);
    expect(kmItems[0]?.category).toBe("PROMO");
    expect(kmItems[0]?.source).toBe("PROMO");

    const kmHits = searchVoiceKm(kmItems, "ตอนนี้มีโปรรับสิ้นปีอะไรลดราคาบ้าง", "PROMO");
    expect(kmHits).toHaveLength(1);
    expect(kmHits[0]?.spokenAnswer).toContain("โปรรับสิ้นปี");
    expect(kmHits[0]?.spokenAnswer).toContain("49");
  });
});
