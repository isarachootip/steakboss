import { describe, expect, it } from "vitest";
import {
  extractPoCategories,
  filterPoProducts,
  type SearchablePoProduct,
} from "@/domain/po-product-search";

const SAMPLE_PRODUCTS: SearchablePoProduct[] = [
  { id: "1", sku: "SB-BF-237B9F", name: "สเต็กเนื้อ ริบอาย แถม เกรวี่", stockQty: 15, categoryId: "cat-beef", categoryName: "สเต็กเนื้อ", categorySortOrder: 1 },
  { id: "2", sku: "SB-BF-D19436", name: "สเต็กเนื้อนำเข้าเกรดดี ริบอาย พริกไทยดำ", stockQty: 8, categoryId: "cat-beef", categoryName: "สเต็กเนื้อ", categorySortOrder: 1 },
  { id: "3", sku: "SB-BF-2623B2", name: "สเต็กเนื้อ เซอร์ลอยน์ หมักพริกไทยดำ", stockQty: 20, categoryId: "cat-beef", categoryName: "สเต็กเนื้อ", categorySortOrder: 1 },
  { id: "4", sku: "SB-CK-02625F", name: "สเต็กอีซี่ ไก่นุ่ม ถุงละ 5 ชิ้น หมักพริกไทยดำ", stockQty: 30, categoryId: "cat-chicken", categoryName: "สเต็กไก่", categorySortOrder: 2 },
  { id: "5", sku: "SB-BF-61527A", name: "สเต็กเนื้อ สัน BIG หมัก เปปเปอร์", stockQty: 5, categoryId: "cat-beef", categoryName: "สเต็กเนื้อ", categorySortOrder: 1 },
];

describe("filterPoProducts & extractPoCategories", () => {
  it("extracts sorted categories with item counts", () => {
    const cats = extractPoCategories(SAMPLE_PRODUCTS);
    expect(cats).toEqual([
      { id: "cat-beef", name: "สเต็กเนื้อ", sortOrder: 1, count: 4 },
      { id: "cat-chicken", name: "สเต็กไก่", sortOrder: 2, count: 1 },
    ]);
  });

  it("filters by selected category before applying search tokens", () => {
    const chickenOnly = filterPoProducts(SAMPLE_PRODUCTS, "พริกไทยดำ", {
      categoryId: "cat-chicken",
    });
    expect(chickenOnly.map((p) => p.id)).toEqual(["4"]);

    const beefOnly = filterPoProducts(SAMPLE_PRODUCTS, "พริกไทยดำ", {
      categoryId: "cat-beef",
    });
    expect(beefOnly.map((p) => p.id)).toEqual(["3", "2"]);
  });

  it("matches multi-token Thai and English+Thai queries", () => {
    expect(filterPoProducts(SAMPLE_PRODUCTS, "ริบอาย พริก").map((p) => p.id)).toEqual(["2"]);
    expect(filterPoProducts(SAMPLE_PRODUCTS, "เนื้อ big").map((p) => p.id)).toEqual(["5"]);
    expect(filterPoProducts(SAMPLE_PRODUCTS, "sb-bf-237").map((p) => p.id)).toEqual(["1"]);
  });

  it("excludes already selected product IDs and respects limit", () => {
    const res = filterPoProducts(SAMPLE_PRODUCTS, "พริกไทยดำ", {
      categoryId: "ALL",
      excludeIds: new Set(["2"]),
      limit: 1,
    });
    expect(res).toHaveLength(1);
    expect(res[0]?.id).not.toBe("2");
  });
});
