import { describe, expect, it } from "vitest";
import {
  addPromotionCampaignLines,
  buildActiveOrderPromotions,
  countOrderPromoProducts,
  extractOrderPickerCategories,
  filterOrderPickerProducts,
  upsertAdminOrderLine,
  type AdminCatalogProductOption,
  type AdminOrderDraftLine,
} from "@/domain/admin-order-catalog";
import type { PromotionDto } from "@/domain/promotion-types";

const NOW = new Date("2026-12-25T12:00:00.000Z");

const CATEGORIES = [
  { id: "cat-chicken", slug: "chicken", name: "สเต็กไก่", sortOrder: 1 },
  { id: "cat-pork", slug: "pork", name: "สเต็กหมู", sortOrder: 2 },
  { id: "cat-sauce", slug: "sauce", name: "ซอส & เครื่องเคียง", sortOrder: 3 },
  { id: "cat-empty", slug: "empty", name: "หมวดว่าง", sortOrder: 4 },
];

const PRODUCTS: AdminCatalogProductOption[] = [
  {
    id: "p-chicken-1",
    sku: "CHK-01",
    name: "สเต็กไก่นุ่มพริกไทยดำ",
    categoryId: "cat-chicken",
    categorySlug: "chicken",
    categoryName: "สเต็กไก่",
    priceBaht: 155,
    activePromoPriceBaht: 139,
    isOnPromotion: true,
    wholesalePriceBaht: 120,
    availableStock: 25,
  },
  {
    id: "p-chicken-2",
    sku: "CHK-02",
    name: "สเต็กไก่สไปซี่",
    categoryId: "cat-chicken",
    categorySlug: "chicken",
    categoryName: "สเต็กไก่",
    priceBaht: 155,
    activePromoPriceBaht: null,
    isOnPromotion: false,
    wholesalePriceBaht: 120,
    availableStock: 10,
  },
  {
    id: "p-pork-1",
    sku: "PRK-01",
    name: "สเต็กหมูสันคอ",
    categoryId: "cat-pork",
    categorySlug: "pork",
    categoryName: "สเต็กหมู",
    priceBaht: 175,
    activePromoPriceBaht: null,
    isOnPromotion: false,
    wholesalePriceBaht: 140,
    availableStock: 15,
  },
  {
    id: "p-sauce-1",
    sku: "SCE-01",
    name: "ซอสพริกไทยดำ 500 กรัม",
    categoryId: "cat-sauce",
    categorySlug: "sauce",
    categoryName: "ซอส & เครื่องเคียง",
    priceBaht: 56,
    activePromoPriceBaht: 49,
    isOnPromotion: true,
    wholesalePriceBaht: 45,
    availableStock: 30,
  },
];

function makePromotion(overrides: Partial<PromotionDto>): PromotionDto {
  return {
    id: "promo-1",
    title: "โปรสเต็กไก่สุดคุ้ม",
    subtitle: "ลดพิเศษ",
    badgeText: "HOT",
    bannerTitle: null,
    description: null,
    footerText: null,
    lineOrderUrl: null,
    imageUrl: "/promo.jpg",
    actionLabel: "คลิก",
    actionUrl: null,
    startDate: "2026-12-01T00:00:00.000Z",
    endDate: "2026-12-31T23:59:59.000Z",
    isActive: true,
    archivedAt: null,
    sortOrder: 1,
    items: [],
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const PROMOTIONS: PromotionDto[] = [
  makePromotion({
    id: "promo-active",
    title: "โปรต้อนรับปีใหม่",
    badgeText: "NEW YEAR",
    sortOrder: 1,
    items: [
      {
        id: "pi-1",
        productId: "p-chicken-1",
        productSlug: "chk-1",
        productName: "สเต็กไก่นุ่มพริกไทยดำ",
        productImage: "/img.jpg",
        regularPriceBaht: 155,
        promoPriceBaht: 129,
        sortOrder: 1,
      },
      {
        id: "pi-2",
        productId: "p-pork-1",
        productSlug: "prk-1",
        productName: "สเต็กหมูสันคอ",
        productImage: "/img.jpg",
        regularPriceBaht: 175,
        promoPriceBaht: 159,
        sortOrder: 2,
      },
    ],
  }),
  makePromotion({
    id: "promo-scheduled",
    title: "โปรล่วงหน้าวันเด็ก",
    badgeText: "PRE-ORDER",
    startDate: "2027-01-01T00:00:00.000Z",
    endDate: "2027-01-15T23:59:59.000Z",
    sortOrder: 2,
    items: [
      {
        id: "pi-3",
        productId: "p-chicken-2",
        productSlug: "chk-2",
        productName: "สเต็กไก่สไปซี่",
        productImage: "/img.jpg",
        regularPriceBaht: 155,
        promoPriceBaht: 135,
        sortOrder: 1,
      },
    ],
  }),
  makePromotion({
    id: "promo-expired",
    title: "โปรหมดอายุแล้ว",
    startDate: "2026-11-01T00:00:00.000Z",
    endDate: "2026-11-30T23:59:59.000Z",
    sortOrder: 0,
    items: [
      {
        id: "pi-4",
        productId: "p-chicken-2",
        productSlug: "chk-2",
        productName: "สเต็กไก่สไปซี่",
        productImage: "/img.jpg",
        regularPriceBaht: 155,
        promoPriceBaht: 99,
        sortOrder: 1,
      },
    ],
  }),
  makePromotion({
    id: "promo-empty",
    title: "แบนเนอร์ประชาสัมพันธ์ไม่มีสินค้า",
    items: [],
  }),
];

describe("extractOrderPickerCategories", () => {
  it("returns only categories with products, sorted by sortOrder with counts", () => {
    const result = extractOrderPickerCategories(PRODUCTS, CATEGORIES);
    expect(result).toEqual([
      { id: "cat-chicken", slug: "chicken", name: "สเต็กไก่", sortOrder: 1, count: 2 },
      { id: "cat-pork", slug: "pork", name: "สเต็กหมู", sortOrder: 2, count: 1 },
      { id: "cat-sauce", slug: "sauce", name: "ซอส & เครื่องเคียง", sortOrder: 3, count: 1 },
    ]);
  });

  it("falls back to product category metadata when category list is omitted", () => {
    const result = extractOrderPickerCategories(PRODUCTS, []);
    expect(result).toHaveLength(3);
    expect(result.find((c) => c.id === "cat-chicken")?.count).toBe(2);
  });
});

describe("buildActiveOrderPromotions", () => {
  it("keeps ACTIVE and SCHEDULED promotions with valid discounted catalog items", () => {
    const active = buildActiveOrderPromotions(PROMOTIONS, PRODUCTS, NOW);
    expect(active.map((p) => p.id)).toEqual(["promo-active", "promo-scheduled"]);
    expect(active[0]?.status).toBe("ACTIVE");
    expect(active[1]?.status).toBe("SCHEDULED");
    expect(active[0]?.items).toHaveLength(2);
  });

  it("excludes promotion items that are missing from catalog or not actually discounted", () => {
    const invalidPromo = makePromotion({
      id: "promo-invalid",
      items: [
        {
          id: "pi-x",
          productId: "missing-product",
          productSlug: "x",
          productName: "Missing",
          productImage: "",
          regularPriceBaht: 100,
          promoPriceBaht: 80,
          sortOrder: 1,
        },
        {
          id: "pi-y",
          productId: "p-chicken-2",
          productSlug: "chk-2",
          productName: "สเต็กไก่สไปซี่",
          productImage: "",
          regularPriceBaht: 155,
          promoPriceBaht: 155,
          sortOrder: 2,
        },
      ],
    });
    const active = buildActiveOrderPromotions([invalidPromo], PRODUCTS, NOW);
    expect(active).toEqual([]);
  });
});

describe("filterOrderPickerProducts & countOrderPromoProducts", () => {
  const activePromos = buildActiveOrderPromotions(PROMOTIONS, PRODUCTS, NOW);

  it("counts all unique products on direct promotion or inside active/scheduled campaigns", () => {
    // p-chicken-1 (direct + promo-active), p-pork-1 (promo-active), p-chicken-2 (promo-scheduled), p-sauce-1 (direct)
    expect(countOrderPromoProducts(PRODUCTS, activePromos)).toBe(4);
  });

  it("filters by category and combines with text query", () => {
    const catOnly = filterOrderPickerProducts({
      products: PRODUCTS,
      filter: { kind: "CATEGORY", categoryId: "cat-chicken" },
      query: "",
      activePromotions: activePromos,
    });
    expect(catOnly.map((item) => item.product.id)).toEqual([
      "p-chicken-1",
      "p-chicken-2",
    ]);

    const catAndQuery = filterOrderPickerProducts({
      products: PRODUCTS,
      filter: { kind: "CATEGORY", categoryId: "cat-chicken" },
      query: "สไปซี่",
      activePromotions: activePromos,
    });
    expect(catAndQuery.map((item) => item.product.id)).toEqual(["p-chicken-2"]);
  });

  it("filters all promo products and picks the lowest valid promo price with campaign metadata", () => {
    const promoAll = filterOrderPickerProducts({
      products: PRODUCTS,
      filter: { kind: "PROMO", promotionId: null },
      query: "",
      activePromotions: activePromos,
    });
    expect(promoAll).toHaveLength(4);
    const chicken1 = promoAll.find((i) => i.product.id === "p-chicken-1");
    expect(chicken1?.displayPriceBaht).toBe(129);
    expect(chicken1?.promotionId).toBe("promo-active");
    expect(chicken1?.isDiscounted).toBe(true);

    const sauce1 = promoAll.find((i) => i.product.id === "p-sauce-1");
    expect(sauce1?.displayPriceBaht).toBe(49);
    expect(sauce1?.promotionId).toBeNull();
    expect(sauce1?.isDiscounted).toBe(true);
  });

  it("filters to a specific promotion campaign and attaches its promotionId and price", () => {
    const campaignItems = filterOrderPickerProducts({
      products: PRODUCTS,
      filter: { kind: "PROMO", promotionId: "promo-active" },
      query: "",
      activePromotions: activePromos,
    });
    expect(campaignItems.map((i) => i.product.id)).toEqual([
      "p-chicken-1",
      "p-pork-1",
    ]);
    expect(campaignItems[0]?.displayPriceBaht).toBe(129);
    expect(campaignItems[0]?.promotionId).toBe("promo-active");
    expect(campaignItems[1]?.displayPriceBaht).toBe(159);
    expect(campaignItems[1]?.promotionId).toBe("promo-active");
  });

  it("matches promotion title in search query across ALL view", () => {
    const matched = filterOrderPickerProducts({
      products: PRODUCTS,
      filter: { kind: "ALL" },
      query: "ปีใหม่",
      activePromotions: activePromos,
    });
    expect(matched.map((i) => i.product.id)).toEqual(["p-chicken-1", "p-pork-1"]);
  });
});

describe("upsertAdminOrderLine & addPromotionCampaignLines", () => {
  it("adds new line with promotionId and increments/upgrades existing lines", () => {
    let lines: AdminOrderDraftLine[] = [];
    lines = upsertAdminOrderLine(lines, "p-chicken-1");
    expect(lines).toEqual([{ productId: "p-chicken-1", quantity: 1 }]);

    lines = upsertAdminOrderLine(lines, "p-chicken-1", "promo-active");
    expect(lines).toEqual([
      { productId: "p-chicken-1", quantity: 2, promotionId: "promo-active" },
    ]);

    // Adding again without promotionId preserves the already-applied promotionId
    lines = upsertAdminOrderLine(lines, "p-chicken-1");
    expect(lines).toEqual([
      { productId: "p-chicken-1", quantity: 3, promotionId: "promo-active" },
    ]);
  });

  it("adds all items from a promotion campaign at once", () => {
    const activePromos = buildActiveOrderPromotions(PROMOTIONS, PRODUCTS, NOW);
    const lines = addPromotionCampaignLines([], activePromos[0]!);
    expect(lines).toEqual([
      { productId: "p-chicken-1", quantity: 1, promotionId: "promo-active" },
      { productId: "p-pork-1", quantity: 1, promotionId: "promo-active" },
    ]);
  });
});
