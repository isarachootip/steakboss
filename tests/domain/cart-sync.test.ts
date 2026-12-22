import { describe, expect, it } from "vitest";
import {
  hasQuotePriceDrift,
  reconcileCartWithActiveCatalog,
  type CartItem,
  type CatalogActiveItem,
} from "@/lib/cart-sync";

function makeCartItem(overrides?: Partial<CartItem>): CartItem {
  return {
    productId: "prod-1",
    slug: "pork-chop",
    name: "พอร์คชอป",
    priceBaht: 120,
    promoPriceBaht: null,
    wholesalePriceBaht: 95,
    bulkPriceBaht: 90,
    bulkMinQty: 10,
    packSize: 1,
    weightGrams: 180,
    imgUrl: "/img/pork.jpg",
    quantity: 2,
    ...overrides,
  };
}

function makeLiveItem(overrides?: Partial<CatalogActiveItem>): CatalogActiveItem {
  return {
    id: "prod-1",
    slug: "pork-chop",
    name: "พอร์คชอป",
    priceBaht: 120,
    activePromoPriceBaht: null,
    wholesalePriceBaht: 95,
    bulkPriceBaht: 90,
    bulkMinQty: 10,
    packSize: 1,
    weightGrams: 180,
    platedImgUrl: "/img/pork.jpg",
    ...overrides,
  };
}

describe("cart-sync price update detection", () => {
  it("reports priceUpdatedCount = 0 when live catalog prices match cart", () => {
    const items = [makeCartItem()];
    const activeMap = new Map([["prod-1", makeLiveItem()]]);
    const res = reconcileCartWithActiveCatalog(items, activeMap);
    expect(res.removedCount).toBe(0);
    expect(res.priceUpdatedCount).toBe(0);
    expect(res.nextItems[0]?.priceBaht).toBe(120);
  });

  it("increments priceUpdatedCount and updates prices when retail or promo price changes", () => {
    const items = [makeCartItem({ priceBaht: 120 })];
    const activeMap = new Map([["prod-1", makeLiveItem({ priceBaht: 135 })]]);
    const res = reconcileCartWithActiveCatalog(items, activeMap);
    expect(res.priceUpdatedCount).toBe(1);
    expect(res.nextItems[0]?.priceBaht).toBe(135);

    const promoMap = new Map([
      ["prod-1", makeLiveItem({ priceBaht: 120, activePromoPriceBaht: 99 })],
    ]);
    const promoRes = reconcileCartWithActiveCatalog(items, promoMap);
    expect(promoRes.priceUpdatedCount).toBe(1);
    expect(promoRes.nextItems[0]?.promoPriceBaht).toBe(99);
  });

  it("detects live quote price drift between local cart resolution and server quote", () => {
    const local = { "prod-1": { unitPriceBaht: 120 } };
    expect(hasQuotePriceDrift(local, [{ productId: "prod-1", unitPriceBaht: 120 }])).toBe(false);
    expect(hasQuotePriceDrift(local, [{ productId: "prod-1", unitPriceBaht: 125.5 }])).toBe(true);
    expect(hasQuotePriceDrift(local, undefined)).toBe(false);
  });
});
