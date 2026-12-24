import { describe, expect, it } from "vitest";
import {
  buildLiveOrderResumePrompt,
  buildLiveResumeContext,
  hasResumableLiveSession,
  isFatalLiveCloseReason,
  isPureForeignScriptNoise,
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

  it("triggers proactive rollover at 3 minutes or 20k prompt tokens", () => {
    expect(PROACTIVE_ROLLOVER_AGE_MS).toBe(180_000);
    expect(PROACTIVE_ROLLOVER_PROMPT_TOKENS).toBe(20_000);
    expect(shouldTriggerProactiveRollover({ socketAgeMs: 120_000, lastPromptTokens: 15_000 })).toBe(false);
    expect(
      shouldTriggerProactiveRollover({ socketAgeMs: PROACTIVE_ROLLOVER_AGE_MS, lastPromptTokens: 5_000 })
    ).toBe(true);
    expect(
      shouldTriggerProactiveRollover({ socketAgeMs: 45_000, lastPromptTokens: PROACTIVE_ROLLOVER_PROMPT_TOKENS })
    ).toBe(true);
  });

  it("retains up to 12 recent transcript turns in buildLiveResumeContext for multi-turn continuity", () => {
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
    const turns = Array.from({ length: 14 }, (_, idx) => ({
      id: `t-${idx}`,
      speaker: (idx % 2 === 0 ? "USER" : "JESSY") as "USER" | "JESSY",
      text: `ข้อความลำดับที่ ${idx + 1}`,
    }));

    const ctx = buildLiveResumeContext(state, CATALOG, turns);
    expect(ctx).not.toContain("ข้อความลำดับที่ 1\n");
    expect(ctx).not.toContain("ข้อความลำดับที่ 2\n");
    expect(ctx).toContain("ข้อความลำดับที่ 3");
    expect(ctx).toContain("ข้อความลำดับที่ 14");
  });

  it("identifies whether an unfinished session has resumable state or conversation", () => {
    const emptyState: LiveVoiceOrderState = {
      items: [],
      deliveryMethod: null,
      customerName: "",
      customerPhone: "",
      addressText: "",
      postalCode: "",
      couponCode: "",
      note: "",
    };
    expect(hasResumableLiveSession(emptyState, [])).toBe(false);
    expect(
      hasResumableLiveSession(emptyState, [
        { id: "s1", speaker: "SYSTEM", text: "เชื่อมต่อแล้ว" },
      ])
    ).toBe(false);
    expect(
      hasResumableLiveSession(
        { ...emptyState, items: [{ productId: "p-tbone", quantity: 1 }] },
        []
      )
    ).toBe(true);
    expect(
      hasResumableLiveSession(emptyState, [
        { id: "u1", speaker: "USER", text: "เอาพอร์คชอป" },
      ])
    ).toBe(true);
  });

  it("builds exact next-step resume context and filters foreign-script noise turns", () => {
    const state: LiveVoiceOrderState = {
      items: [{ productId: "p-tbone", quantity: 1 }],
      deliveryMethod: "FACTORY_PICKUP",
      customerName: "",
      customerPhone: "",
      addressText: "",
      postalCode: "",
      couponCode: "",
      note: "",
    };

    const ctx = buildLiveResumeContext(state, CATALOG, [
      { id: "1", speaker: "USER", text: "เอาทีโบน 1 แพ็ค รับเองหน้าร้าน" },
      { id: "2", speaker: "USER", text: "那麼你看" },
      { id: "3", speaker: "USER", text: "nhìn đi đánh" },
    ]);

    expect(ctx).toContain("สเต๊กเนื้อทีโบน");
    expect(ctx).toContain("รับเองหน้าร้าน");
    expect(ctx).toContain("ชื่อผู้รับ");
    expect(ctx).toContain("เบอร์โทร");
    expect(ctx).toContain("ห้ามถามซ้ำ");
    expect(ctx).not.toContain("那麼你看");
    expect(ctx).not.toContain("nhìn đi đánh");
  });

  it("flags Vietnamese and non-Thai Latin diacritic hallucinations as foreign noise while keeping Thai and plain ASCII English", () => {
    expect(isPureForeignScriptNoise("nhìn đi đánh")).toBe(true);
    expect(isPureForeignScriptNoise("cảm ơn bạn")).toBe(true);
    expect(isPureForeignScriptNoise("那麼你看")).toBe(true);
    expect(isPureForeignScriptNoise("ยืนยันครับ")).toBe(false);
    expect(isPureForeignScriptNoise("ok confirm")).toBe(false);
    expect(isPureForeignScriptNoise("สเต๊กเนื้อ สัน P 2 แพ็ค")).toBe(false);
  });

  it("embeds a pending user message when reconnecting from text input", () => {
    const state: LiveVoiceOrderState = {
      items: [{ productId: "p-tbone", quantity: 1 }],
      deliveryMethod: "FACTORY_PICKUP",
      customerName: "คุณต้น",
      customerPhone: "0812345678",
      addressText: "",
      postalCode: "",
      couponCode: "",
      note: "",
    };
    const prompt = buildLiveOrderResumePrompt(state, CATALOG, [], "ยืนยันเลยครับ");
    expect(prompt).toContain("ข้อมูลครบแล้ว");
    expect(prompt).toContain("ยืนยันเลยครับ");
    expect(prompt).toContain("ห้ามทักทาย");
  });

  it("classifies quota/auth close events as fatal and transient drops as recoverable", () => {
    expect(isFatalLiveCloseReason({ code: 1006, reason: "" })).toBe(false);
    expect(isFatalLiveCloseReason({ code: 1011, reason: "Internal error" })).toBe(false);
    expect(isFatalLiveCloseReason({ code: 1008, reason: "Quota exceeded 429" })).toBe(true);
    expect(isFatalLiveCloseReason({ code: 1008, reason: "Invalid API key" })).toBe(true);
  });
});
