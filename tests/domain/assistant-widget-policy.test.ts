import { describe, expect, it } from "vitest";
import {
  isVoiceCallActive,
  mapVoiceItemsToCartInputs,
  resolvePanelCloseAction,
  shouldHideAssistantWidget,
} from "@/domain/assistant-widget-policy";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

const SAMPLE_CATALOG: LiveCatalogItem[] = [
  {
    id: "p-pork",
    slug: "pork-chop-kp",
    name: "พอร์คชอป KP",
    categoryName: "หมู",
    priceBaht: 120,
    wholesalePriceBaht: 95,
    bulkPriceBaht: 88,
    bulkMinQty: 5,
    packSize: 10,
    weightGrams: 180,
    platedImgUrl: "/images/pork.jpg",
  },
  {
    id: "p-chick",
    slug: "chicken-spicy",
    name: "สเต๊กไก่สไปซี่",
    categoryName: "ไก่",
    priceBaht: 85,
    wholesalePriceBaht: 70,
    weightGrams: 160,
    platedImgUrl: "/images/chicken.jpg",
  },
];

describe("assistant-widget-policy", () => {
  it("classifies active vs non-active voice call statuses accurately", () => {
    expect(isVoiceCallActive("CONNECTING")).toBe(true);
    expect(isVoiceCallActive("LISTENING")).toBe(true);
    expect(isVoiceCallActive("SPEAKING")).toBe(true);
    expect(isVoiceCallActive("SUBMITTING")).toBe(true);

    expect(isVoiceCallActive("IDLE")).toBe(false);
    expect(isVoiceCallActive("ORDERED")).toBe(false);
    expect(isVoiceCallActive("ERROR")).toBe(false);
  });

  it("hides widget on /voice, when CartDrawer is open, and on /orders/:no/pay when idle", () => {
    expect(
      shouldHideAssistantWidget({
        pathname: "/voice",
        cartDrawerOpen: false,
        voiceStatus: "LISTENING",
      })
    ).toBe(true);

    expect(
      shouldHideAssistantWidget({
        pathname: "/",
        cartDrawerOpen: true,
        voiceStatus: "IDLE",
      })
    ).toBe(true);

    expect(
      shouldHideAssistantWidget({
        pathname: "/orders/SB-2026-001/pay",
        cartDrawerOpen: false,
        voiceStatus: "IDLE",
      })
    ).toBe(true);

    expect(
      shouldHideAssistantWidget({
        pathname: "/orders/SB-2026-001/pay",
        cartDrawerOpen: false,
        voiceStatus: "LISTENING",
      })
    ).toBe(false);

    expect(
      shouldHideAssistantWidget({
        pathname: "/",
        cartDrawerOpen: false,
        voiceStatus: "IDLE",
      })
    ).toBe(false);

    expect(
      shouldHideAssistantWidget({
        pathname: "/guides",
        cartDrawerOpen: false,
        voiceStatus: "SPEAKING",
      })
    ).toBe(false);
  });

  it("minimizes instead of closing when a voice call is active", () => {
    expect(resolvePanelCloseAction("LISTENING")).toBe("MINIMIZE");
    expect(resolvePanelCloseAction("SPEAKING")).toBe("MINIMIZE");
    expect(resolvePanelCloseAction("CONNECTING")).toBe("MINIMIZE");
    expect(resolvePanelCloseAction("IDLE")).toBe("CLOSE");
    expect(resolvePanelCloseAction("ORDERED")).toBe("CLOSE");
    expect(resolvePanelCloseAction("ERROR")).toBe("CLOSE");
  });

  it("maps valid voice order items to CartProvider addItem inputs with pricing parity", () => {
    const mapped = mapVoiceItemsToCartInputs(
      [
        { productId: "p-pork", quantity: 3 },
        { productId: "p-chick", quantity: 2 },
        { productId: "missing-id", quantity: 4 },
        { productId: "p-pork", quantity: 0 },
      ],
      SAMPLE_CATALOG
    );

    expect(mapped).toEqual([
      {
        quantity: 3,
        input: {
          productId: "p-pork",
          slug: "pork-chop-kp",
          name: "พอร์คชอป KP",
          priceBaht: 120,
          wholesalePriceBaht: 95,
          bulkPriceBaht: 88,
          bulkMinQty: 5,
          packSize: 10,
          weightGrams: 180,
          imgUrl: "/images/pork.jpg",
        },
      },
      {
        quantity: 2,
        input: {
          productId: "p-chick",
          slug: "chicken-spicy",
          name: "สเต๊กไก่สไปซี่",
          priceBaht: 85,
          wholesalePriceBaht: 70,
          bulkPriceBaht: null,
          bulkMinQty: 0,
          packSize: 1,
          weightGrams: 160,
          imgUrl: "/images/chicken.jpg",
        },
      },
    ]);
  });
});
