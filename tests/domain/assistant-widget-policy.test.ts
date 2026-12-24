import { describe, expect, it } from "vitest";
import {
  ASSISTANT_VOICE_ROUTE,
  buildExternalVoiceBrowserUrl,
  isVoiceCallActive,
  isVoiceCallConversing,
  mapVoiceItemsToCartInputs,
  resolveAssistantAutoOpenTab,
  resolvePanelCloseAction,
  resolveVoiceMicOrbState,
  shouldHideAssistantWidget,
  stripAssistantQueryParam,
} from "@/domain/assistant-widget-policy";
import { buildSteakbossQuickReply } from "@/services/adapters/line-flex";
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
    expect(isVoiceCallActive("THINKING")).toBe(true);
    expect(isVoiceCallActive("SPEAKING")).toBe(true);
    expect(isVoiceCallActive("SUBMITTING")).toBe(true);

    expect(isVoiceCallConversing("LISTENING")).toBe(true);
    expect(isVoiceCallConversing("THINKING")).toBe(true);
    expect(isVoiceCallConversing("SPEAKING")).toBe(true);
    expect(isVoiceCallConversing("CONNECTING")).toBe(false);
    expect(isVoiceCallConversing("SUBMITTING")).toBe(false);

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

  it("resolves assistant auto-open query parameter for voice and chat tabs", () => {
    expect(resolveAssistantAutoOpenTab("?assistant=voice")).toBe("VOICE");
    expect(resolveAssistantAutoOpenTab("?foo=1&assistant=VOICE")).toBe("VOICE");
    expect(resolveAssistantAutoOpenTab(new URLSearchParams("assistant=chat"))).toBe("CHAT");
    expect(resolveAssistantAutoOpenTab("?assistant=unknown")).toBeNull();
    expect(resolveAssistantAutoOpenTab("")).toBeNull();
  });

  it("strips only the assistant query param while preserving other params and hash", () => {
    expect(stripAssistantQueryParam("/", "assistant=voice", "")).toBe("/");
    expect(
      stripAssistantQueryParam("/", "assistant=voice&openExternalBrowser=1", "#menu")
    ).toBe("/?openExternalBrowser=1#menu");
    expect(stripAssistantQueryParam("/products/ribeye", "ref=line&assistant=chat", "")).toBe(
      "/products/ribeye?ref=line"
    );
  });

  it("builds external browser URL preserving assistant=voice and openExternalBrowser=1", () => {
    expect(buildExternalVoiceBrowserUrl("https://steakdd.tamadee.online/?ref=line")).toBe(
      "https://steakdd.tamadee.online/?ref=line&assistant=voice&openExternalBrowser=1"
    );
  });

  it("points LINE quick reply voice button directly to the storefront voice widget route", () => {
    const quickReply = buildSteakbossQuickReply("https://steakdd.tamadee.online/");
    const voiceItem = quickReply.items.find(
      (item) => item.action.type === "uri" && item.action.label.includes("Jessy")
    );
    expect(voiceItem?.action).toEqual({
      type: "uri",
      label: "🎙️ โทรคุยกับน้อง Jessy",
      uri: `https://steakdd.tamadee.online/liff?next=${encodeURIComponent(ASSISTANT_VOICE_ROUTE)}&openExternalBrowser=1`,
    });
  });

  it("classifies microphone orb visual state accurately before and during calls", () => {
    expect(resolveVoiceMicOrbState("IDLE", false)).toBe("DISCONNECTED");
    expect(resolveVoiceMicOrbState("IDLE", true)).toBe("DISCONNECTED");
    expect(resolveVoiceMicOrbState("ORDERED", false)).toBe("DISCONNECTED");
    expect(resolveVoiceMicOrbState("ERROR", false)).toBe("DISCONNECTED");

    expect(resolveVoiceMicOrbState("CONNECTING", false)).toBe("BUSY");
    expect(resolveVoiceMicOrbState("THINKING", false)).toBe("BUSY");
    expect(resolveVoiceMicOrbState("THINKING", true)).toBe("BUSY");
    expect(resolveVoiceMicOrbState("SUBMITTING", false)).toBe("BUSY");

    expect(resolveVoiceMicOrbState("SPEAKING", false)).toBe("SPEAKING");
    expect(resolveVoiceMicOrbState("SPEAKING", true)).toBe("SPEAKING");

    expect(resolveVoiceMicOrbState("LISTENING", false)).toBe("LISTENING");
    expect(resolveVoiceMicOrbState("LISTENING", true)).toBe("MUTED");
  });
});
