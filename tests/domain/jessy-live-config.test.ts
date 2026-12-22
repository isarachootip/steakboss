import { Behavior } from "@google/genai";
import { describe, expect, it } from "vitest";
import {
  applyLiveDeliveryDetails,
  applyLiveItemOps,
  buildJessyContextWindowCompressionConfig,
  buildJessyLiveSystemInstruction,
  buildJessyLiveToolDeclarations,
  buildJessyRealtimeInputConfig,
  buildJessySessionResumptionConfig,
  createInitialLiveOrderState,
  getMissingLiveOrderFields,
  pickPreferredLiveModel,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";

const SAMPLE_CATALOG = [
  {
    id: "p-pork",
    slug: "pork-chop-kp",
    name: "พอร์คชอป KP",
    categoryName: "หมู",
    priceBaht: 120,
    wholesalePriceBaht: 95,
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

describe("Jessy Gemini Live Voice domain config & order reducer", () => {
  it("picks the highest-priority bidiGenerateContent model from API model list", () => {
    const withV4 = [
      { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-4-live-translate", supportedGenerationMethods: ["bidiGenerateContent"] },
      { name: "models/gemini-3.1-flash-live-preview", supportedGenerationMethods: ["bidiGenerateContent"] },
      { name: "models/gemini-4-live", supportedGenerationMethods: ["bidiGenerateContent"] },
    ];
    expect(pickPreferredLiveModel(withV4)).toBe("gemini-4-live");

    const models = [
      { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-4-live-translate", supportedGenerationMethods: ["bidiGenerateContent"] },
      { name: "models/gemini-2.5-flash-native-audio-preview-12-2025", supportedGenerationMethods: ["bidiGenerateContent"] },
      { name: "models/gemini-3.1-flash-live-preview", supportedGenerationMethods: ["bidiGenerateContent"] },
    ];
    expect(pickPreferredLiveModel(models)).toBe("gemini-3.1-flash-live-preview");

    const legacyOnly = [
      { name: "models/gemini-2.5-flash-native-audio-preview-12-2025", supportedGenerationMethods: ["bidiGenerateContent"] },
    ];
    expect(pickPreferredLiveModel(legacyOnly)).toBe("gemini-2.5-flash-native-audio-preview-12-2025");

    expect(pickPreferredLiveModel([])).toBeNull();
  });

  it("builds Jessy Thai system instruction with real catalog and saved address", () => {
    const prompt = buildJessyLiveSystemInstruction({
      catalog: SAMPLE_CATALOG,
      wholesaleMinPacks: 10,
      bkkShipBaht: 60,
      upcShipBaht: 120,
      freeShipThreshold: 990,
      savedAddress: {
        recipientName: "คุณต้น",
        phone: "0812345678",
        addressLine: "88/9 ถ.รามอินทรา กทม.",
        postalCode: "10230",
      },
    });
    expect(prompt).toContain("น้อง Jessy");
    expect(prompt).toContain("p-pork");
    expect(prompt).toContain("พอร์คชอป KP");
    expect(prompt).toContain("10230");
    expect(prompt).toContain("submit_confirmed_order");
  });

  it("exposes the 5 required Gemini Live function declarations including search_catalog and search_voice_km", () => {
    const tools = buildJessyLiveToolDeclarations();
    const names = tools.map((t) => t.name);
    expect(names).toEqual([
      "search_catalog",
      "search_voice_km",
      "update_cart_items",
      "set_delivery_details",
      "submit_confirmed_order",
    ]);

    const submitTool = tools.find((t) => t.name === "submit_confirmed_order");
    expect(submitTool?.behavior).toBe(Behavior.NON_BLOCKING);
    for (const tool of tools.filter((t) => t.name !== "submit_confirmed_order")) {
      expect(tool.behavior).not.toBe(Behavior.NON_BLOCKING);
    }
  });

  it("instructs Jessy to immediately say waiting message while creating order", () => {
    const prompt = buildJessyLiveSystemInstruction({
      catalog: SAMPLE_CATALOG,
      wholesaleMinPacks: 10,
      bkkShipBaht: 60,
      upcShipBaht: 120,
      freeShipThreshold: 990,
      savedAddress: null,
    });
    expect(prompt).toContain("กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่ค่ะ");
  });

  it("keeps large catalogs slim (category directory + capped highlights + search_catalog rule) to prevent context bloat", () => {
    const largeCatalog = Array.from({ length: 90 }, (_, idx) => ({
      id: idx === 70 ? "p-porkchop-70" : `p-item-${idx}`,
      slug: idx === 70 ? "pork-chop-premium" : `item-${idx}`,
      name: idx === 70 ? "สเต๊กหมูพอร์คชอป PREMIUM แถม เกรวี่" : `เมนูทดสอบ ${idx}`,
      categoryName: idx >= 65 ? "หมู" : "อาหารพร้อมทาน",
      priceBaht: 143.75,
      wholesalePriceBaht: 115,
      weightGrams: 320,
      availableStock: idx === 70 ? 0 : 5,
      platedImgUrl: "/images/pork.jpg",
    }));

    const prompt = buildJessyLiveSystemInstruction({
      catalog: largeCatalog,
      wholesaleMinPacks: 10,
      bkkShipBaht: 60,
      upcShipBaht: 120,
      freeShipThreshold: 990,
      savedAddress: null,
    });

    expect(prompt).toContain("หมู");
    expect(prompt).toContain("อาหารพร้อมทาน");
    expect(prompt).toContain("search_catalog");
    // Must not dump all 90 items into systemInstruction (keeps token count low)
    const listedProductLines = prompt
      .split("\n")
      .filter((line) => /^p-(?:item-\d+|porkchop-70)\s*\|/.test(line.trim()));
    expect(listedProductLines.length).toBeGreaterThan(0);
    expect(listedProductLines.length).toBeLessThanOrEqual(12);
    expect(prompt.length).toBeLessThan(3500);
  });

  it("disables automatic activity detection in PTT mode and enables tuned VAD in AUTO mode", () => {
    const pttConfig = buildJessyRealtimeInputConfig("PTT");
    expect(pttConfig.automaticActivityDetection?.disabled).toBe(true);

    const autoConfig = buildJessyRealtimeInputConfig("AUTO");
    expect(autoConfig.automaticActivityDetection?.disabled).toBeUndefined();
    expect(autoConfig.automaticActivityDetection?.silenceDurationMs).toBe(700);
  });

  it("builds sessionResumption config with optional trimmed handle", () => {
    expect(buildJessySessionResumptionConfig()).toEqual({});
    expect(buildJessySessionResumptionConfig("   ")).toEqual({});
    expect(buildJessySessionResumptionConfig("  handle-xyz  ")).toEqual({
      handle: "handle-xyz",
    });
  });

  it("merges live cart item operations and delivery details safely", () => {
    const valid = new Set(SAMPLE_CATALOG.map((c) => c.id));
    const init = createInitialLiveOrderState({
      customerName: "คุณต้น",
      customerPhone: null,
      savedAddress: {
        recipientName: "คุณต้น",
        phone: "0812345678",
        addressLine: "88/9 ถ.รามอินทรา กทม.",
        postalCode: "10230",
      },
    });

    const withItems: LiveVoiceOrderState = {
      ...init,
      items: applyLiveItemOps(
        init.items,
        [
          { action: "ADD", productId: "p-pork", quantity: 2 },
          { action: "ADD", productId: "bad-id", quantity: 1 },
        ],
        valid
      ),
    };
    expect(withItems.items).toEqual([{ productId: "p-pork", quantity: 2 }]);
    expect(getMissingLiveOrderFields(withItems)).toEqual([
      "DELIVERY_METHOD",
      "CUSTOMER_PHONE",
    ]);

    const ready = applyLiveDeliveryDetails(
      withItems,
      { useSavedAddress: true },
      {
        recipientName: "คุณต้น",
        phone: "0812345678",
        addressLine: "88/9 ถ.รามอินทรา กทม.",
        postalCode: "10230",
      }
    );
    expect(ready.deliveryMethod).toBe("COLD_CHAIN");
    expect(ready.postalCode).toBe("10230");
    expect(getMissingLiveOrderFields(ready)).toEqual([]);
  });

  it("builds sliding-window context compression config to avoid long-session output collapse", () => {
    const compression = buildJessyContextWindowCompressionConfig();
    expect(compression).toEqual({
      triggerTokens: "24000",
      slidingWindow: {
        targetTokens: "12000",
      },
    });
  });

  it("enforces concise, bundled, short-answer questioning rules in the system instruction", () => {
    const prompt = buildJessyLiveSystemInstruction({
      catalog: SAMPLE_CATALOG,
      wholesaleMinPacks: 10,
      bkkShipBaht: 60,
      upcShipBaht: 120,
      freeShipThreshold: 990,
      savedAddress: null,
    });
    expect(prompt).toContain("1–2 ประโยค");
    expect(prompt).toContain("รวบ");
    expect(prompt).toContain("ห้ามถามซ้ำ");
  });

  it("omits the fresh greeting and pins resumeContext at the top when reconnecting", () => {
    const prompt = buildJessyLiveSystemInstruction({
      catalog: SAMPLE_CATALOG,
      wholesaleMinPacks: 10,
      bkkShipBaht: 60,
      upcShipBaht: 120,
      freeShipThreshold: 990,
      savedAddress: null,
      resumeContext: "ตะกร้ามี พอร์คชอป KP 1 แพ็ค | ขาด: ชื่อและเบอร์โทร",
    });
    expect(prompt).toContain("ห้ามทักทายเริ่มใหม่");
    expect(prompt).toContain("ตะกร้ามี พอร์คชอป KP 1 แพ็ค");
    expect(prompt).not.toContain('ทักทายสั้นๆ เช่น "สวัสดีค่ะ');
  });
});
