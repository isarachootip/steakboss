import { afterEach, describe, expect, it, vi } from "vitest";
import { verifySlipWithGeminiVision } from "@/services/adapters/gemini-slip.adapter";
import { verifySlipWithAdapter } from "@/services/adapters/slip.adapter";
import { resolveSlipVerifyEngine } from "@/domain/slip-verifier";

function makeGeminiResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
    }),
    { status, headers: { "Content-Type": "application/json" } }
  );
}

describe("gemini-slip.adapter & provider resolution", () => {
  const originalEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    SLIP_VERIFY_PROVIDER: process.env.SLIP_VERIFY_PROVIDER,
    SLIP_VERIFY_API_URL: process.env.SLIP_VERIFY_API_URL,
    SLIP_VERIFY_API_KEY: process.env.SLIP_VERIFY_API_KEY,
  };

  afterEach(() => {
    process.env.GEMINI_API_KEY = originalEnv.GEMINI_API_KEY;
    process.env.SLIP_VERIFY_PROVIDER = originalEnv.SLIP_VERIFY_PROVIDER;
    process.env.SLIP_VERIFY_API_URL = originalEnv.SLIP_VERIFY_API_URL;
    process.env.SLIP_VERIFY_API_KEY = originalEnv.SLIP_VERIFY_API_KEY;
    vi.restoreAllMocks();
  });

  const baseInput = {
    slipBase64: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    expectedAmountBaht: 98,
    expectedPromptPayId: "0636395619",
    expectedPromptPayName: "อิศระ ชูทิพย์",
    orderCreatedAt: new Date("2026-12-22T23:20:00+07:00"),
  };

  it("auto-verifies when amount, receiver, and transfer datetime match (high & medium confidence) and requests JSON output", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    let capturedBody = "";
    const fetchFn: typeof fetch = vi.fn(async (_url, init) => {
      capturedBody = String(init?.body ?? "");
      return makeGeminiResponse({
        isSlip: true,
        amount: 98,
        receiver: "นาย อิศระ ชูทิพย์",
        receiverAccount: "xxx-xxx-5619",
        refNumber: "20261222TTB98001",
        transferDateTime: "2026-12-22T23:21:00+07:00",
        transferDateRaw: "22 ธ.ค. 69 23:21",
        confidence: "medium",
      });
    });

    const res = await verifySlipWithGeminiVision(
      baseInput,
      "hash-1",
      fetchFn,
      new Date("2026-12-22T23:25:00+07:00")
    );
    expect(res.status).toBe("VERIFIED");
    expect(res.provider).toBe("gemini");
    expect(res.transRef).toBe("20261222TTB98001");
    expect(res.transferAt?.toISOString()).toBe("2026-12-22T16:21:00.000Z");

    const parsedReq = JSON.parse(capturedBody) as {
      generationConfig?: { maxOutputTokens?: number; responseMimeType?: string };
    };
    expect(parsedReq.generationConfig?.responseMimeType).toBe("application/json");
    expect((parsedReq.generationConfig?.maxOutputTokens ?? 0) >= 1024).toBe(true);
  });

  it("rejects old slips transferred well before order creation", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    const fetchFn: typeof fetch = vi.fn(async () =>
      makeGeminiResponse({
        isSlip: true,
        amount: 98,
        receiver: "นาย อิศระ ชูทิพย์",
        receiverAccount: "xxx-xxx-5619",
        refNumber: "OLD-REF-001",
        transferDateTime: "2026-12-22T20:00:00+07:00",
        confidence: "high",
      })
    );

    const res = await verifySlipWithGeminiVision(
      baseInput,
      "hash-old",
      fetchFn,
      new Date("2026-12-22T23:25:00+07:00")
    );
    expect(res.status).toBe("REJECTED");
    expect(res.reason).toContain("เก่ากว่าเวลาสั่งซื้อ");
  });

  it("routes to PENDING_MANUAL when transfer datetime is unreadable or confidence is low", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    const missingDateFetch: typeof fetch = vi.fn(async () =>
      makeGeminiResponse({
        isSlip: true,
        amount: 98,
        receiver: "นาย อิศระ ชูทิพย์",
        receiverAccount: "xxx-xxx-5619",
        refNumber: "NO-DATE-1",
        transferDateTime: "",
        confidence: "high",
      })
    );

    const r1 = await verifySlipWithGeminiVision(
      baseInput,
      "hash-nodate",
      missingDateFetch,
      new Date("2026-12-22T23:25:00+07:00")
    );
    expect(r1.status).toBe("PENDING_MANUAL");
    expect(r1.reason).toContain("วัน-เวลา");

    const lowConfFetch: typeof fetch = vi.fn(async () =>
      makeGeminiResponse({
        isSlip: true,
        amount: 98,
        receiver: "นาย อิศระ ชูทิพย์",
        transferDateTime: "2026-12-22T23:21:00+07:00",
        confidence: "low",
      })
    );
    const r2 = await verifySlipWithGeminiVision(
      baseInput,
      "hash-low",
      lowConfFetch,
      new Date("2026-12-22T23:25:00+07:00")
    );
    expect(r2.status).toBe("PENDING_MANUAL");
  });

  it("resolves active engine cleanly across AUTO/MANUAL, external Slip API, and Gemini", async () => {
    expect(
      resolveSlipVerifyEngine({
        mode: "MANUAL",
        envProvider: "gemini",
        hasGeminiKey: true,
        hasExternalApi: true,
      })
    ).toBe("manual");

    expect(
      resolveSlipVerifyEngine({
        mode: "AUTO",
        envProvider: "slipok",
        hasGeminiKey: true,
        hasExternalApi: true,
      })
    ).toBe("slipok");

    expect(
      resolveSlipVerifyEngine({
        mode: "AUTO",
        envProvider: "manual",
        hasGeminiKey: true,
        hasExternalApi: false,
      })
    ).toBe("gemini");

    expect(
      resolveSlipVerifyEngine({
        mode: "AUTO",
        envProvider: "manual",
        hasGeminiKey: false,
        hasExternalApi: false,
      })
    ).toBe("manual");

    // In MANUAL mode, verifySlipWithAdapter immediately returns PENDING_MANUAL without calling network
    process.env.GEMINI_API_KEY = "test-key";
    const manualRes = await verifySlipWithAdapter({
      ...baseInput,
      slipVerifyMode: "MANUAL",
    });
    expect(manualRes.status).toBe("PENDING_MANUAL");
    expect(manualRes.provider).toBe("manual");
  });
});
