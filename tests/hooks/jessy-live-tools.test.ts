import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import { executeJessyLiveToolCall } from "@/hooks/jessy-live-tools";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";

const SAMPLE_SESSION_META = {
  token: "auth_tokens/test",
  model: "gemini-4-live",
  voiceName: "Aoede",
  apiVersion: "v1alpha",
  talkMode: "PTT",
  maxDurationSec: 600,
  silenceTimeoutSec: 60,
  channel: "WEB",
  customerName: "คุณต้น",
  customerPhone: "0812345678",
  savedAddress: null,
  wholesaleMinPacks: 10,
  bkkShipBaht: 60,
  upcShipBaht: 120,
  freeShipThreshold: 990,
  catalog: [
    {
      id: "p-pork",
      slug: "pork-chop",
      name: "พอร์คชอป",
      voiceName: "พอร์คชอปพรีเมียม",
      voiceAliases: ["หมูติดกระดูก"],
      voiceNote: "เนื้อนุ่ม แถมเกรวี่",
      categoryName: "หมู",
      priceBaht: 120,
      wholesalePriceBaht: 95,
      weightGrams: 180,
      platedImgUrl: "/images/pork.jpg",
    },
  ],
  kmEntries: [
    {
      id: "km-1",
      category: "STORAGE",
      question: "เก็บช่องฟรีซได้นานแค่ไหน",
      keywords: ["ช่องฟรีซ", "เก็บ", "กี่เดือน"],
      spokenAnswer: "เก็บในช่องฟรีซ -18 องศาได้นาน 6 เดือนถึง 1 ปีค่ะ",
      source: "KM",
    },
  ],
  systemInstruction: "test",
} satisfies LiveVoiceSessionResponse;

const READY_ORDER_STATE: LiveVoiceOrderState = {
  items: [{ productId: "p-pork", quantity: 2 }],
  deliveryMethod: "FACTORY_PICKUP",
  customerName: "คุณต้น",
  customerPhone: "0812345678",
  addressText: "",
  postalCode: "",
  couponCode: "",
  note: "",
};

describe("executeJessyLiveToolCall (submit_confirmed_order lifecycle)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("toggles submitting state around order creation and reports created order", async () => {
    const events: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        events.push("fetch");
        return new Response(
          JSON.stringify({
            order: { orderNo: "SB261212-TEST", totalBaht: 240, status: "PENDING_PAYMENT" },
          }),
          { status: 201 }
        );
      })
    );

    const res = await executeJessyLiveToolCall({
      call: { id: "c1", name: "submit_confirmed_order", args: { confirmedByCustomer: true } },
      sessionMeta: SAMPLE_SESSION_META,
      currentState: READY_ORDER_STATE,
      onStateChange: vi.fn(),
      onOrderCreated: (order) => events.push(`created:${order.orderNo}`),
      onOrderSubmittingChange: (submitting) => events.push(`submitting:${String(submitting)}`),
    });

    expect(res.ok).toBe(true);
    expect(res.orderNo).toBe("SB261212-TEST");
    expect(events).toEqual([
      "submitting:true",
      "fetch",
      "created:SB261212-TEST",
      "submitting:false",
    ]);
  });

  it("clears submitting state cleanly when order creation API returns an error", async () => {
    const submittingChanges: boolean[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "ข้อมูลไม่ครบ" }), { status: 400 }))
    );

    const res = await executeJessyLiveToolCall({
      call: { id: "c2", name: "submit_confirmed_order", args: { confirmedByCustomer: true } },
      sessionMeta: SAMPLE_SESSION_META,
      currentState: READY_ORDER_STATE,
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
      onOrderSubmittingChange: (submitting) => submittingChanges.push(submitting),
    });

    expect(res.ok).toBe(false);
    expect(submittingChanges).toEqual([true, false]);
  });

  it("prevents duplicate order submission when an order is already submitting or created", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const inFlightRes = await executeJessyLiveToolCall({
      call: { id: "c3", name: "submit_confirmed_order", args: { confirmedByCustomer: true } },
      sessionMeta: SAMPLE_SESSION_META,
      currentState: READY_ORDER_STATE,
      isOrderSubmitting: () => true,
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
    });
    expect(inFlightRes.ok).toBe(true);
    expect(inFlightRes.inProgress).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();

    const alreadyCreatedRes = await executeJessyLiveToolCall({
      call: { id: "c4", name: "submit_confirmed_order", args: { confirmedByCustomer: true } },
      sessionMeta: SAMPLE_SESSION_META,
      currentState: READY_ORDER_STATE,
      getCreatedOrder: () => ({
        orderNo: "SB261212-DONE",
        totalBaht: 240,
        status: "PENDING_PAYMENT",
      }),
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
    });
    expect(alreadyCreatedRes.ok).toBe(true);
    expect(alreadyCreatedRes.orderNo).toBe("SB261212-DONE");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("answers store FAQ queries via search_voice_km tool from sessionMeta.kmEntries", async () => {
    const res = await executeJessyLiveToolCall({
      call: { id: "c5", name: "search_voice_km", args: { query: "เก็บช่องฟรีซได้กี่เดือน" } },
      sessionMeta: SAMPLE_SESSION_META,
      currentState: READY_ORDER_STATE,
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
    });
    expect(res.ok).toBe(true);
    expect(res.totalMatches).toBe(1);
    const matches = res.matches as Array<{ spokenAnswer: string }>;
    expect(matches[0]?.spokenAnswer).toContain("6 เดือนถึง 1 ปี");
  });

  it("returns active PROMO entries via search_voice_km and matches campaign titles in search_catalog", async () => {
    const promoSessionMeta: LiveVoiceSessionResponse = {
      ...SAMPLE_SESSION_META,
      catalog: [
        {
          ...SAMPLE_SESSION_META.catalog[0]!,
          activePromoPriceBaht: 49,
          promoCampaignTitles: ["โปรรับสิ้นปี"],
        },
      ],
      kmEntries: [
        ...(SAMPLE_SESSION_META.kmEntries ?? []),
        {
          id: "promo:yearend",
          category: "PROMO",
          question: "โปรโมชัน โปรรับสิ้นปี",
          keywords: ["โปรโมชัน", "โปรรับสิ้นปี", "ลดราคา"],
          spokenAnswer: "ตอนนี้มีแคมเปญ โปรรับสิ้นปี เมนูร่วมรายการ พอร์คชอปพรีเมียม เหลือ 49 บาท ค่ะ",
          source: "PROMO",
        },
      ],
    };

    const kmRes = await executeJessyLiveToolCall({
      call: { id: "c6", name: "search_voice_km", args: { query: "โปรรับสิ้นปี", category: "PROMO" } },
      sessionMeta: promoSessionMeta,
      currentState: READY_ORDER_STATE,
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
    });
    expect(kmRes.ok).toBe(true);
    expect(kmRes.totalMatches).toBe(1);
    expect((kmRes.matches as Array<{ spokenAnswer: string }>)[0]?.spokenAnswer).toContain("49 บาท");

    const catRes = await executeJessyLiveToolCall({
      call: { id: "c7", name: "search_catalog", args: { query: "โปรรับสิ้นปี" } },
      sessionMeta: promoSessionMeta,
      currentState: READY_ORDER_STATE,
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
    });
    expect(catRes.ok).toBe(true);
    expect(catRes.totalMatches).toBe(1);
  });

  it("delegates submit_confirmed_order to unified idempotent executor and surfaces missingFields on NEEDS_INFO", async () => {
    const submitOrderUnified = vi.fn(async () => ({
      status: "NEEDS_INFO" as const,
      missingFields: ["CUSTOMER_NAME" as const, "CUSTOMER_PHONE" as const],
      error: "ข้อมูลยังไม่ครบ: ชื่อผู้รับ, เบอร์โทร",
    }));

    const res = await executeJessyLiveToolCall({
      call: { id: "c8", name: "submit_confirmed_order", args: { confirmedByCustomer: true } },
      sessionMeta: SAMPLE_SESSION_META,
      currentState: READY_ORDER_STATE,
      submitOrderUnified,
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
    });

    expect(submitOrderUnified).toHaveBeenCalledWith("TOOL");
    expect(res.ok).toBe(false);
    expect(res.missingFields).toEqual(["CUSTOMER_NAME", "CUSTOMER_PHONE"]);
  });

  it("searches primary catalog first and falls back to fallbackCatalog only when primary has 0 matches", async () => {
    const metaWithFallback: LiveVoiceSessionResponse = {
      ...SAMPLE_SESSION_META,
      catalog: [
        {
          id: "p-chicken",
          slug: "chicken-spicy",
          name: "สเต๊กไก่สไปซี่",
          categoryName: "ไก่",
          priceBaht: 79,
          wholesalePriceBaht: 65,
          weightGrams: 180,
          platedImgUrl: "/images/chick.jpg",
        },
      ],
      fallbackCatalog: [
        {
          id: "p-chicken-fallback",
          slug: "chicken-classic",
          name: "สเต๊กไก่คลาสสิค",
          categoryName: "ไก่",
          priceBaht: 65,
          wholesalePriceBaht: 52,
          weightGrams: 240,
          platedImgUrl: "/images/chick2.jpg",
        },
        {
          id: "p-pork-fallback",
          slug: "pork-easy-big",
          name: "สเต๊กอีซี หมูนุ่มBIG หมักพริกไทยดำ",
          categoryName: "หมู",
          priceBaht: 45,
          wholesalePriceBaht: 36,
          weightGrams: 150,
          platedImgUrl: "/images/pork-big.jpg",
        },
      ],
    };

    const primaryRes = await executeJessyLiveToolCall({
      call: { id: "c9", name: "search_catalog", args: { query: "สเต๊กไก่" } },
      sessionMeta: metaWithFallback,
      currentState: READY_ORDER_STATE,
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
    });
    expect(primaryRes.ok).toBe(true);
    expect(primaryRes.usedFallback).toBe(false);
    expect(primaryRes.totalMatches).toBe(1);
    expect((primaryRes.matches as Array<{ productId: string }>)[0]?.productId).toBe("p-chicken");

    const fallbackRes = await executeJessyLiveToolCall({
      call: { id: "c10", name: "search_catalog", args: { query: "สเต๊กหมู" } },
      sessionMeta: metaWithFallback,
      currentState: READY_ORDER_STATE,
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
    });
    expect(fallbackRes.ok).toBe(true);
    expect(fallbackRes.usedFallback).toBe(true);
    expect(fallbackRes.totalMatches).toBe(1);
    expect((fallbackRes.matches as Array<{ productId: string }>)[0]?.productId).toBe("p-pork-fallback");
  });

  it("allows update_cart_items to add a product discovered via fallbackCatalog", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "skip" }), { status: 400 }))
    );

    const metaWithFallback: LiveVoiceSessionResponse = {
      ...SAMPLE_SESSION_META,
      catalog: [],
      fallbackCatalog: [
        {
          id: "p-pork-fallback",
          slug: "pork-easy-big",
          name: "สเต๊กอีซี หมูนุ่มBIG หมักพริกไทยดำ",
          categoryName: "หมู",
          priceBaht: 45,
          wholesalePriceBaht: 36,
          weightGrams: 150,
          platedImgUrl: "/images/pork-big.jpg",
        },
      ],
    };

    const onStateChange = vi.fn();
    const res = await executeJessyLiveToolCall({
      call: {
        id: "c11",
        name: "update_cart_items",
        args: { itemOps: [{ action: "ADD", productId: "p-pork-fallback", quantity: 2 }] },
      },
      sessionMeta: metaWithFallback,
      currentState: { ...READY_ORDER_STATE, items: [] },
      onStateChange,
      onOrderCreated: vi.fn(),
    });

    expect(res.ok).toBe(true);
    expect(res.items).toEqual([
      {
        productId: "p-pork-fallback",
        name: "สเต๊กอีซี หมูนุ่มBIG หมักพริกไทยดำ",
        quantity: 2,
      },
    ]);
    expect(onStateChange).toHaveBeenCalledTimes(1);
  });
});
