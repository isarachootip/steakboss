import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  normalizeLineAudioMimeType,
  transcribeThaiAudioWithGemini,
} from "@/services/adapters/gemini-audio.adapter";
import { extractJessyOrderIntentWithGemini } from "@/services/adapters/gemini-order-intent.adapter";
import {
  buildJessyOrderSummaryFlex,
  buildJessyStepQuickReply,
} from "@/services/adapters/line-jessy-flex";

// In-memory state for mocked DB orchestration test
const memState = {
  thread: {
    id: "thread-jessy-1",
    channel: "LINE",
    externalId: "U_JESSY_TEST_1",
    customerName: "คุณต้น",
    userId: "user-1" as string | null,
    mode: "BOT",
    orderDraftJson: null as string | null,
    orderDraftUpdatedAt: null as Date | null,
  },
  messages: [] as Array<{ sender: string; content: string }>,
  createdOrderStatus: "PENDING_PAYMENT",
  lastCreateOrderPayload: null as Record<string, unknown> | null,
};

vi.mock("@/lib/db", () => ({
  db: {
    chatThread: {
      upsert: vi.fn(async () => memState.thread),
      findUnique: vi.fn(async () => memState.thread),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if ("orderDraftJson" in data) {
          memState.thread.orderDraftJson = (data.orderDraftJson as string | null) ?? null;
        }
        if ("orderDraftUpdatedAt" in data) {
          memState.thread.orderDraftUpdatedAt = (data.orderDraftUpdatedAt as Date | null) ?? null;
        }
        if ("userId" in data) {
          memState.thread.userId = (data.userId as string | null) ?? null;
        }
        return memState.thread;
      }),
    },
    chatMessage: {
      create: vi.fn(async ({ data }: { data: { sender: string; content: string } }) => {
        memState.messages.push({ sender: data.sender, content: data.content });
        return data;
      }),
      findMany: vi.fn(async () => [...memState.messages].reverse().slice(0, 6)),
    },
    user: {
      findUnique: vi.fn(async () => ({
        id: "user-1",
        role: "CUSTOMER",
        name: "คุณต้น",
        addresses: [
          {
            recipientName: "คุณต้น สายเนื้อ",
            phone: "0812345678",
            addressLine: "88/9 ถ.รามอินทรา กทม.",
            postalCode: "10230",
            isDefault: true,
          },
        ],
      })),
    },
  },
}));

vi.mock("@/services/product.service", () => ({
  listCatalogProducts: vi.fn(async () => [
    {
      id: "prod-pork-kp",
      slug: "pork-chop-kp",
      name: "พอร์คชอป KP",
      categoryName: "หมู",
      categorySlug: "pork",
      priceBaht: 120,
      wholesalePriceBaht: 95,
      weightGrams: 180,
      platedImgUrl: "/images/pork.jpg",
    },
    {
      id: "prod-chicken-spicy",
      slug: "chicken-spicy",
      name: "สเต๊กไก่สไปซี่",
      categoryName: "ไก่",
      categorySlug: "chicken",
      priceBaht: 85,
      wholesalePriceBaht: 70,
      weightGrams: 160,
      platedImgUrl: "/images/chicken.jpg",
    },
  ]),
}));

vi.mock("@/services/settings.service", () => ({
  getStoreSettings: vi.fn(async () => ({
    bkkShipBaht: 60,
    upcShipBaht: 120,
    freeShipThreshold: 990,
    codFeeBaht: 20,
    wholesaleMinPacks: 10,
    promptpayId: "0932896292",
    promptpayName: "วรัป เจริญโพธิ์",
  })),
}));

vi.mock("@/services/quote.service", () => ({
  quoteCart: vi.fn(async (input: { items: Array<{ productId: string; quantity: number }>; deliveryMethod: string }) => {
    const lines = input.items.map((it) => ({
      product: { id: it.productId, name: it.productId === "prod-pork-kp" ? "พอร์คชอป KP" : "สเต๊กไก่สไปซี่" },
      quantity: it.quantity,
      unitPriceBaht: it.productId === "prod-pork-kp" ? 120 : 85,
      lineTotal: (it.productId === "prod-pork-kp" ? 120 : 85) * it.quantity,
    }));
    const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
    const shipping = input.deliveryMethod === "FACTORY_PICKUP" ? 0 : 60;
    return {
      resolvedLines: lines,
      hasBackorder: memState.createdOrderStatus === "PENDING_APPROVAL",
      pricingTier: "RETAIL",
      packsToWholesale: Math.max(0, 10 - lines.reduce((s, l) => s + l.quantity, 0)),
      subtotalBaht: subtotal,
      discountBaht: 0,
      shippingBaht: shipping,
      totalBaht: subtotal + shipping,
    };
  }),
}));

vi.mock("@/services/line-login.service", () => ({
  upsertCustomerFromLineProfile: vi.fn(async (p: { userId: string; displayName: string }) => ({
    id: "user-1",
    role: "CUSTOMER",
    name: p.displayName,
    lineUserId: p.userId,
  })),
}));

vi.mock("@/services/order.service", () => ({
  createOrder: vi.fn(async (input: Record<string, unknown>) => {
    memState.lastCreateOrderPayload = input;
    return {
      orderNo: "SB261203-JESS",
      totalBaht: 300,
      status: memState.createdOrderStatus,
    };
  }),
  lookupOrderForTracking: vi.fn(),
}));

import { handleJessyPostback } from "@/services/jessy-order.service";
import { handleIncomingLineAudio } from "@/services/line-voice.service";

describe("Jessy LINE Voice-to-Order adapters and end-to-end flow", () => {
  beforeEach(() => {
    memState.thread.mode = "BOT";
    memState.thread.orderDraftJson = null;
    memState.thread.orderDraftUpdatedAt = null;
    memState.messages = [];
    memState.createdOrderStatus = "PENDING_PAYMENT";
    memState.lastCreateOrderPayload = null;
  });

  it("normalizes LINE audio MIME type and transcribes Thai speech via Gemini adapter", async () => {
    expect(normalizeLineAudioMimeType("audio/m4a; codecs=mp4a")).toBe("audio/mp4");
    expect(normalizeLineAudioMimeType("audio/aac")).toBe("audio/aac");

    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      transcript: "ขอสั่งพอร์คชอป 2 ซองครับ",
                      confidence: "high",
                      inaudible: false,
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const stt = await transcribeThaiAudioWithGemini({
      buffer: Buffer.from("fake-m4a-bytes"),
      mimeType: "audio/m4a",
      apiKey: "test-key",
      fetchFn: mockFetch,
    });
    expect(stt).toEqual({
      transcript: "ขอสั่งพอร์คชอป 2 ซองครับ",
      confidence: "high",
      inaudible: false,
    });
  });

  it("validates Gemini order intent JSON strictly with Zod", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      intent: "ORDER_UPDATE",
                      itemOps: [{ action: "ADD", productId: "prod-pork-kp", quantity: 2 }],
                      deliveryMethod: "COLD_CHAIN",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const decision = await extractJessyOrderIntentWithGemini({
      text: "ขอสั่งพอร์คชอป 2 ซอง ส่งรถเย็น",
      draft: null,
      catalog: [
        { id: "prod-pork-kp", name: "พอร์คชอป KP", categoryName: "หมู", priceBaht: 120, wholesalePriceBaht: 95 },
      ],
      recentMessages: [],
      wholesaleMinPacks: 10,
      apiKey: "test-key",
      fetchFn: mockFetch,
    });
    expect(decision?.intent).toBe("ORDER_UPDATE");
    expect(decision?.itemOps).toEqual([{ action: "ADD", productId: "prod-pork-kp", quantity: 2 }]);
  });

  it("sends full catalog beyond 60 items (including pork chops) to Gemini order intent prompt", async () => {
    let sentBody = "";
    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      sentBody = String(init?.body ?? "");
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      intent: "ORDER_UPDATE",
                      itemOps: [{ action: "ADD", productId: "prod-pork-75", quantity: 2 }],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const largeCatalog = Array.from({ length: 85 }, (_, idx) => ({
      id: idx === 75 ? "prod-pork-75" : `prod-item-${idx}`,
      name: idx === 75 ? "สเต๊กหมูพอร์คชอป PREMIUM แถม เกรวี่" : `เมนู ${idx}`,
      categoryName: idx >= 65 ? "หมู" : "อาหารพร้อมทาน",
      priceBaht: 143.75,
      wholesalePriceBaht: 115,
    }));

    const decision = await extractJessyOrderIntentWithGemini({
      text: "ขอสั่งพอร์คชอป 2 ซอง",
      draft: null,
      catalog: largeCatalog,
      recentMessages: [],
      wholesaleMinPacks: 10,
      apiKey: "test-key",
      fetchFn: mockFetch,
    });

    expect(sentBody).toContain("prod-pork-75");
    expect(sentBody).toContain("สเต๊กหมูพอร์คชอป PREMIUM แถม เกรวี่");
    expect(decision?.itemOps).toEqual([{ action: "ADD", productId: "prod-pork-75", quantity: 2 }]);
  });

  it("injects active promotions at top priority into Gemini order intent prompt", async () => {
    let sentBody = "";
    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      sentBody = String(init?.body ?? "");
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      intent: "ORDER_UPDATE",
                      itemOps: [],
                      assistantMessage: "ช่วงนี้มีโปรรับสิ้นปี สเต็กหมู K แถมเกรวี่ 49 บาทค่ะ",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    await extractJessyOrderIntentWithGemini({
      text: "มีเมนูอะไรแนะนำบ้าง",
      draft: null,
      catalog: [
        {
          id: "prod-pork-k",
          name: "สเต็กหมู K แถม เกรวี่",
          categoryName: "หมู",
          priceBaht: 68,
          wholesalePriceBaht: 55,
          activePromoPriceBaht: 49,
        },
      ],
      activePromotionsSummary: "- โปรรับสิ้นปี | เมนูร่วมโปร: สเต็กหมู K แถม เกรวี่ ปกติ ฿68 เหลือ ฿49",
      recentMessages: [],
      wholesaleMinPacks: 10,
      apiKey: "test-key",
      fetchFn: mockFetch,
    });

    expect(sentBody).toContain("โปรรับสิ้นปี");
    expect(sentBody).toContain("ลำดับแรก");
    expect(sentBody).toContain("โปรพิเศษ฿49");
  });

  it("builds Jessy Order Summary Flex and step Quick Reply buttons", () => {
    const qr = buildJessyStepQuickReply({
      missingFields: ["DELIVERY_METHOD"],
      hasSavedAddress: true,
    });
    expect(qr.items.map((i) => i.action.label)).toEqual(
      expect.arrayContaining(["📍 ใช้ที่อยู่เดิม", "🚚 ส่งรถเย็น", "🏪 รับเองหน้าร้าน", "❌ ยกเลิกออเดอร์"])
    );

    const flex = buildJessyOrderSummaryFlex({
      lines: [{ productName: "พอร์คชอป KP", quantity: 2, unitPriceBaht: 120, lineTotalBaht: 240 }],
      pricingTier: "RETAIL",
      subtotalBaht: 240,
      discountBaht: 0,
      shippingBaht: 60,
      totalBaht: 300,
      deliveryMethod: "COLD_CHAIN",
      customerName: "คุณต้น สายเนื้อ",
      customerPhone: "0812345678",
      addressText: "88/9 ถ.รามอินทรา กทม.",
      postalCode: "10230",
      hasBackorder: true,
    });
    const serialized = JSON.stringify(flex);
    expect(serialized).toContain("น้อง Jessy");
    expect(serialized).toContain("jessy_confirm_order");
    expect(serialized).toContain("jessy_cancel_draft");
    expect(serialized).toContain("฿300");
    expect(serialized).toContain("ไม่เกิน 3 วัน");
    expect(serialized).not.toContain("รอสรุปราคา");
  });

  it("runs complete voice-to-order flow: ask steak -> add items -> saved address -> summary Flex -> confirm real LINE order", async () => {
    const fakeDownload = async () => ({ buffer: Buffer.from("audio"), contentType: "audio/m4a" });

    // Turn 1: Generic voice "ขอสั่งซื้อ steak" -> Jessy asks which menu & logs [เสียง]
    const turn1 = await handleIncomingLineAudio({
      lineUserId: "U_JESSY_TEST_1",
      customerName: "คุณต้น",
      userId: "user-1",
      messageId: "audio-1",
      downloadFn: fakeDownload,
      transcribeFn: async () => ({ transcript: "ขอสั่งซื้อ steak", confidence: "high", inaudible: false }),
      extractFn: async () => null, // exercise deterministic fallback
    });
    expect(turn1.mode).toBe("BOT");
    expect(turn1.reply).toContain("น้อง Jessy");
    expect(memState.messages[0]?.content).toBe("[เสียง]: ขอสั่งซื้อ steak");

    // Turn 2: Voice "เอาพอร์คชอป 2 ซอง" -> adds item, offers saved address
    const turn2 = await handleIncomingLineAudio({
      lineUserId: "U_JESSY_TEST_1",
      customerName: "คุณต้น",
      userId: "user-1",
      messageId: "audio-2",
      downloadFn: fakeDownload,
      transcribeFn: async () => ({ transcript: "เอาพอร์คชอป 2 ซอง", confidence: "high", inaudible: false }),
      extractFn: async () => null,
    });
    expect(turn2.reply).toContain("พอร์คชอป KP");
    expect(turn2.reply).toContain("ที่อยู่เดิม");
    expect(memState.thread.orderDraftJson).not.toBeNull();

    // Turn 3: Tap "📍 ใช้ที่อยู่เดิม" postback -> returns Order Summary Flex ready to confirm
    const turn3 = await handleJessyPostback({
      lineUserId: "U_JESSY_TEST_1",
      customerName: "คุณต้น",
      action: "jessy_use_saved_addr",
    });
    expect(turn3.flexMessages?.[0]?.type).toBe("flex");
    expect(JSON.stringify(turn3.flexMessages?.[0])).toContain("jessy_confirm_order");

    // Turn 4: Voice "ยืนยันสั่งซื้อเลย" -> creates real LINE PromptPay order & clears draft
    const turn4 = await handleIncomingLineAudio({
      lineUserId: "U_JESSY_TEST_1",
      customerName: "คุณต้น",
      userId: "user-1",
      messageId: "audio-4",
      downloadFn: fakeDownload,
      transcribeFn: async () => ({ transcript: "ยืนยันสั่งซื้อเลย", confidence: "high", inaudible: false }),
      extractFn: async () => null,
    });
    expect(turn4.reply).toContain("SB261203-JESS");
    expect(turn4.reply).toContain("QR พร้อมเพย์");
    expect(memState.lastCreateOrderPayload).toMatchObject({
      channel: "LINE",
      paymentMethod: "PROMPTPAY",
      deliveryMethod: "COLD_CHAIN",
      postalCode: "10230",
    });
    expect(memState.thread.orderDraftJson).toBeNull();
  });

  it("handles backorder PENDING_APPROVAL confirmation and inaudible voice fallback gracefully", async () => {
    const fakeDownload = async () => ({ buffer: Buffer.from("audio"), contentType: "audio/m4a" });

    // Inaudible audio
    const inaudibleRes = await handleIncomingLineAudio({
      lineUserId: "U_JESSY_TEST_1",
      customerName: "คุณต้น",
      messageId: "audio-noise",
      downloadFn: fakeDownload,
      transcribeFn: async () => ({ transcript: "", confidence: "low", inaudible: true }),
    });
    expect(inaudibleRes.mode).toBe("AUDIO_FALLBACK");
    expect(inaudibleRes.reply).toContain("ฟังเสียงไม่ค่อยชัด");

    // Order confirmation uses latest price + immediate QR + 3-day delivery SLA note
    memState.createdOrderStatus = "PENDING_PAYMENT";
    await handleIncomingLineAudio({
      lineUserId: "U_JESSY_TEST_1",
      customerName: "คุณต้น",
      userId: "user-1",
      messageId: "audio-bo",
      downloadFn: fakeDownload,
      transcribeFn: async () => ({ transcript: "ขอสั่งพอร์คชอป 2 ซอง ใช้ที่อยู่เดิม", confidence: "high", inaudible: false }),
      extractFn: async () => null,
    });
    const confirmed = await handleJessyPostback({
      lineUserId: "U_JESSY_TEST_1",
      customerName: "คุณต้น",
      action: "jessy_confirm_order",
    });
    expect(confirmed.createdOrderNo).toBe("SB261203-JESS");
    expect(confirmed.text).toContain("QR พร้อมเพย์");
    expect(confirmed.text).toContain("ไม่เกิน 3 วัน");
    expect(memState.thread.orderDraftJson).toBeNull();
  });
});
