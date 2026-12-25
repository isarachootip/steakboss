import { describe, expect, it } from "vitest";
import {
  resolveQuickAddDisplayPrice,
  selectCartQuickAddProducts,
  shouldNavigateToMenuOnContinueShopping,
  toQuickAddCartInput,
  type QuickAddCatalogProduct,
} from "@/domain/cart-upsell";

function makeProduct(
  overrides: Partial<QuickAddCatalogProduct> & { id: string }
): QuickAddCatalogProduct {
  return {
    slug: `slug-${overrides.id}`,
    name: `สินค้า ${overrides.id}`,
    priceBaht: 100,
    activePromoPriceBaht: null,
    isOnPromotion: false,
    wholesalePriceBaht: 80,
    bulkPriceBaht: null,
    bulkMinQty: 0,
    packSize: 1,
    weightGrams: 180,
    platedImgUrl: `/images/${overrides.id}.jpg`,
    availableStock: 20,
    isNew: false,
    tag: "",
    sortOrder: 10,
    ...overrides,
  };
}

describe("shouldNavigateToMenuOnContinueShopping", () => {
  it("stays on current page when already on home or promotions routes", () => {
    expect(shouldNavigateToMenuOnContinueShopping("/")).toBe(false);
    expect(shouldNavigateToMenuOnContinueShopping("/promotions")).toBe(false);
    expect(shouldNavigateToMenuOnContinueShopping("/promotions/summer-deal")).toBe(false);
  });

  it("navigates to /#menu from product detail, checkout, account, or unknown routes", () => {
    expect(shouldNavigateToMenuOnContinueShopping("/products/pork-steak")).toBe(true);
    expect(shouldNavigateToMenuOnContinueShopping("/checkout")).toBe(true);
    expect(shouldNavigateToMenuOnContinueShopping("/account")).toBe(true);
    expect(shouldNavigateToMenuOnContinueShopping("/track")).toBe(true);
    expect(shouldNavigateToMenuOnContinueShopping(null)).toBe(true);
  });
});

describe("resolveQuickAddDisplayPrice", () => {
  it("returns retail price when no discount tier applies", () => {
    const p = makeProduct({ id: "p1", priceBaht: 120 });
    expect(
      resolveQuickAddDisplayPrice(p, { qualifiesWholesale: false, qualifiesRetail10: false })
    ).toBe(120);
  });

  it("applies active promotion price when lower than retail", () => {
    const p = makeProduct({
      id: "p2",
      priceBaht: 100,
      isOnPromotion: true,
      activePromoPriceBaht: 79,
    });
    expect(
      resolveQuickAddDisplayPrice(p, { qualifiesWholesale: false, qualifiesRetail10: false })
    ).toBe(79);
  });

  it("applies 10% retail tier discount when qualifiesRetail10 is true", () => {
    const p = makeProduct({ id: "p3", priceBaht: 100 });
    expect(
      resolveQuickAddDisplayPrice(p, { qualifiesWholesale: false, qualifiesRetail10: true })
    ).toBe(90);
  });

  it("picks lowest eligible price between promo and wholesale for wholesale role", () => {
    const promoCheaper = makeProduct({
      id: "p4",
      priceBaht: 100,
      wholesalePriceBaht: 80,
      isOnPromotion: true,
      activePromoPriceBaht: 65,
    });
    const wholesaleCheaper = makeProduct({
      id: "p5",
      priceBaht: 100,
      wholesalePriceBaht: 70,
      isOnPromotion: true,
      activePromoPriceBaht: 85,
    });
    expect(
      resolveQuickAddDisplayPrice(promoCheaper, { qualifiesWholesale: true })
    ).toBe(65);
    expect(
      resolveQuickAddDisplayPrice(wholesaleCheaper, { qualifiesWholesale: true })
    ).toBe(70);
  });
});

describe("selectCartQuickAddProducts", () => {
  it("excludes items already in cart and out-of-stock products", () => {
    const catalog = [
      makeProduct({ id: "in-cart", availableStock: 10 }),
      makeProduct({ id: "sold-out", availableStock: 0 }),
      makeProduct({ id: "negative-stock", availableStock: -2 }),
      makeProduct({ id: "eligible", availableStock: 5 }),
    ];

    const result = selectCartQuickAddProducts(catalog, new Set(["in-cart"]), {
      qualifiesWholesale: false,
    });

    expect(result.map((r) => r.product.id)).toEqual(["eligible"]);
  });

  it("prioritizes promotions, then featured/new tags, then sortOrder and caps at limit", () => {
    const catalog = [
      makeProduct({ id: "plain-2", sortOrder: 2 }),
      makeProduct({ id: "plain-1", sortOrder: 1 }),
      makeProduct({ id: "new-item", isNew: true, sortOrder: 50 }),
      makeProduct({ id: "tagged-item", tag: "ขายดี", sortOrder: 30 }),
      makeProduct({
        id: "promo-b",
        isOnPromotion: true,
        activePromoPriceBaht: 49,
        sortOrder: 20,
      }),
      makeProduct({
        id: "promo-a",
        isOnPromotion: true,
        activePromoPriceBaht: 40,
        sortOrder: 5,
      }),
      makeProduct({ id: "plain-3", sortOrder: 3 }),
    ];

    const result = selectCartQuickAddProducts(catalog, new Set(), {
      qualifiesWholesale: false,
      limit: 6,
    });

    expect(result.map((r) => r.product.id)).toEqual([
      "promo-a",
      "promo-b",
      "tagged-item",
      "new-item",
      "plain-1",
      "plain-2",
    ]);
    expect(result[0]?.badgeLabel).toBe("โปรพิเศษ");
    expect(result[2]?.badgeLabel).toBe("ขายดี");
    expect(result[3]?.badgeLabel).toBe("ใหม่");
    expect(result[4]?.badgeLabel).toBeNull();
  });

  it("returns empty list when no eligible items remain", () => {
    const catalog = [
      makeProduct({ id: "a", availableStock: 0 }),
      makeProduct({ id: "b", availableStock: 5 }),
    ];
    expect(
      selectCartQuickAddProducts(catalog, new Set(["b"]), {
        qualifiesWholesale: false,
      })
    ).toEqual([]);
  });

  it("maps product into complete AddCartItemInput preserving promo and tier pricing", () => {
    const product = makeProduct({
      id: "p-map",
      priceBaht: 68,
      isOnPromotion: true,
      activePromoPriceBaht: 49,
      wholesalePriceBaht: 54,
      bulkPriceBaht: 45,
      bulkMinQty: 20,
      packSize: 1,
      weightGrams: 190,
    });

    expect(toQuickAddCartInput(product)).toEqual({
      productId: "p-map",
      slug: "slug-p-map",
      name: "สินค้า p-map",
      priceBaht: 68,
      promoPriceBaht: 49,
      wholesalePriceBaht: 54,
      bulkPriceBaht: 45,
      bulkMinQty: 20,
      packSize: 1,
      weightGrams: 190,
      imgUrl: "/images/p-map.jpg",
    });
  });
});
