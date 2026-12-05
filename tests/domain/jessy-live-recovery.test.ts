import { describe, expect, it } from "vitest";
import {
  buildLiveOrderResumePrompt,
  buildLiveSilentHandoffPrompt,
  PROACTIVE_ROLLOVER_AGE_MS,
  PROACTIVE_ROLLOVER_PROMPT_TOKENS,
  shouldTriggerProactiveRollover,
} from "@/domain/jessy-live-recovery";
import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

const CATALOG: LiveCatalogItem[] = [
  {
    id: "p-tbone",
    slug: "beef-tbone",
    name: "สเต๊กเนื้อทีโบน",
    categoryName: "เนื้อวัว",
    priceBaht: 250,
    wholesalePriceBaht: 210,
    weightGrams: 300,
    platedImgUrl: "/images/tbone.jpg",
  },
];

describe("Jessy live session recovery resume prompt", () => {
  it("summarizes existing cart items and delivery details for seamless reconnect", () => {
    const state: LiveVoiceOrderState = {
      items: [{ productId: "p-tbone", quantity: 2 }],
      deliveryMethod: "COLD_CHAIN",
      customerName: "คุณต้น",
      customerPhone: "0812345678",
      addressText: "88/9 ถ.รามอินทรา",
      postalCode: "10230",
      couponCode: "",
      note: "",
    };

    const prompt = buildLiveOrderResumePrompt(state, CATALOG);
    expect(prompt).toContain("สเต๊กเนื้อทีโบน");
    expect(prompt).toContain("2 แพ็ค");
    expect(prompt).toContain("ส่งรถเย็น");
    expect(prompt).toContain("คุณต้น");
    expect(prompt).toContain("10230");
  });

  it("produces a clean reconnect instruction when cart is still empty", () => {
    const state: LiveVoiceOrderState = {
      items: [],
      deliveryMethod: null,
      customerName: "",
      customerPhone: "",
      addressText: "",
      postalCode: "",
      couponCode: "",
      note: "",
    };

    const prompt = buildLiveOrderResumePrompt(state, CATALOG);
    expect(prompt).toContain("เชื่อมต่อสายใหม่");
    expect(prompt).toContain("ยังไม่มีสินค้าในตะกร้า");
  });

  it("triggers proactive silent rollover at 2 minutes or 15k prompt tokens", () => {
    expect(shouldTriggerProactiveRollover({ socketAgeMs: 60_000, lastPromptTokens: 8_000 })).toBe(false);
    expect(
      shouldTriggerProactiveRollover({ socketAgeMs: PROACTIVE_ROLLOVER_AGE_MS, lastPromptTokens: 5_000 })
    ).toBe(true);
    expect(
      shouldTriggerProactiveRollover({ socketAgeMs: 45_000, lastPromptTokens: PROACTIVE_ROLLOVER_PROMPT_TOKENS })
    ).toBe(true);
  });

  it("builds a silent handoff prompt containing cart, delivery, and recent transcript without apology", () => {
    const state: LiveVoiceOrderState = {
      items: [{ productId: "p-tbone", quantity: 2 }],
      deliveryMethod: "FACTORY_PICKUP",
      customerName: "คุณต้น",
      customerPhone: "0812345678",
      addressText: "",
      postalCode: "",
      couponCode: "",
      note: "",
    };

    const handoff = buildLiveSilentHandoffPrompt(state, CATALOG, [
      { id: "1", speaker: "USER", text: "เอาทีโบน 2 แพ็ค รับเองหน้าร้าน" },
      { id: "2", speaker: "JESSY", text: "รับทราบค่ะ ทีโบน 2 แพ็ค รับเองหน้าร้านนะคะ" },
    ]);
    expect(handoff).toContain("สเต๊กเนื้อทีโบน");
    expect(handoff).toContain("เอาทีโบน 2 แพ็ค");
    expect(handoff).toContain("อย่าทักทายซ้ำ");
  });
});
