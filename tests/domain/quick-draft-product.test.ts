import { describe, expect, it } from "vitest";
import {
  buildQuickDraftProductIds,
  findDuplicateProductByName,
  normalizeProductNameForMatch,
  resolveDraftProductImages,
} from "@/domain/quick-draft-product";
import { upsertCatalogDraftRow } from "@/domain/quick-po-draft";
import { createQuickDraftProductSchema } from "@/schemas/product.schema";

describe("quick-draft-product domain logic", () => {
  it("normalizes and detects duplicate product names case-insensitively", () => {
    expect(normalizeProductNameForMatch("  สเต๊ก  เนื้อ   A3  ")).toBe("สเต๊ก เนื้อ a3");

    const catalog = [
      { id: "p1", sku: "SB-BF-001", name: "สเต๊กเนื้อ ริบอาย A3" },
      { id: "p2", sku: "SB-PK-002", name: "พอร์คชอป KP" },
    ];
    expect(findDuplicateProductByName(catalog, "  สเต๊กเนื้อ   ริบอาย a3 ")).toEqual(
      catalog[0]
    );
    expect(findDuplicateProductByName(catalog, "ไส้กรอกเยอรมัน")).toBeNull();
  });

  it("generates category-prefixed SKU/slug and safe placeholder images", () => {
    expect(buildQuickDraftProductIds("beef", "a1b2c3")).toEqual({
      sku: "SB-BF-A1B2C3",
      slug: "draft-beef-a1b2c3",
    });
    expect(buildQuickDraftProductIds("unknown-cat", "ff00aa")).toEqual({
      sku: "SB-GD-FF00AA",
      slug: "draft-unknown-cat-ff00aa",
    });

    const fishImgs = resolveDraftProductImages("fish", "แซลมอนเทริยากิ");
    expect(fishImgs.platedImgUrl).toMatch(/^\/images\/products\//);
    expect(fishImgs.packImgUrl).toMatch(/^\/images\/products\//);

    const fallbackImgs = resolveDraftProductImages("special-custom", "ของพิเศษ");
    expect(fallbackImgs.platedImgUrl).toMatch(/^\/images\/products\//);
    expect(fallbackImgs.packImgUrl).toMatch(/^\/images\/products\//);
  });

  it("validates createQuickDraftProductSchema and supports custom initial qty on upsert", () => {
    const valid = createQuickDraftProductSchema.safeParse({
      name: "  สเต๊กแกะนิวซีแลนด์  ",
      categoryId: "cat-beef",
      wholesalePriceBaht: 185.5,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data).toEqual({
        name: "สเต๊กแกะนิวซีแลนด์",
        categoryId: "cat-beef",
        wholesalePriceBaht: 185.5,
        packSize: 1,
      });
    }

    const tooShort = createQuickDraftProductSchema.safeParse({
      name: "ก",
      categoryId: "cat-beef",
    });
    expect(tooShort.success).toBe(false);

    const rows = upsertCatalogDraftRow(
      [],
      {
        id: "prod-new",
        sku: "SB-BF-A1B2C3",
        name: "สเต๊กแกะนิวซีแลนด์",
        wholesalePriceBaht: 185.5,
      },
      "แพ็ค",
      3
    );
    expect(rows[0]?.qtyText).toBe("3");
    expect(rows[0]?.unitLabel).toBe("แพ็ค");
    expect(rows[0]?.unitPriceText).toBe("185.5");
  });
});
