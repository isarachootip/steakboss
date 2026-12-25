import { z } from "zod";
import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import { parseSlipTransferDateTime } from "@/domain/slip-datetime";
import { validateParsedSlipFields } from "@/domain/slip-verifier";
import { recordServerAiUsage } from "../ai-usage-recorder.service";
import type { SlipVerifyInput, SlipVerifyResult } from "./slip.adapter";

const geminiSlipJsonSchema = z.object({
  isSlip: z.boolean().optional(),
  amount: z.union([z.number(), z.string()]).nullable().optional(),
  receiver: z.string().nullable().optional(),
  receiverAccount: z.string().nullable().optional(),
  refNumber: z.string().nullable().optional(),
  transferDateTime: z.string().nullable().optional(),
  transferDateRaw: z.string().nullable().optional(),
  confidence: z.enum(["high", "medium", "low"]).optional(),
});

const SLIP_VISION_PROMPT = `Analyze this image. Is it a Thai bank / PromptPay transfer slip?
Return ONLY raw JSON (no markdown) with exact keys:
{"isSlip":boolean,"amount":number,"receiver":"string","receiverAccount":"string","refNumber":"string","transferDateTime":"YYYY-MM-DDTHH:mm:ss+07:00","transferDateRaw":"string","confidence":"high"|"medium"|"low"}
Rules:
- Extract exact numeric THB amount, receiver name (Thai/English), receiver PromptPay/account number (even if masked like xxx-xxx-6292), and transaction reference ID.
- Extract transfer date & time: convert Thai Buddhist Era year (พ.ศ., e.g. 2569 or 69) to Gregorian year (ค.ศ., e.g. 2026 = 2569 - 543) and output Thailand timezone ISO 8601 "YYYY-MM-DDTHH:mm:ss+07:00" in transferDateTime, plus the exact printed text in transferDateRaw (e.g. "22 ธ.ค. 69 23:21").
- If not a payment slip, set isSlip to false.`;

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (match) return { mimeType: match[1]!, base64: match[2]! };
  return { mimeType: "image/jpeg", base64: dataUrl };
}

function parseAmountValue(raw: number | string | null | undefined): number | undefined {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : undefined;
  if (typeof raw === "string") {
    const num = Number(raw.replace(/,/g, "").trim());
    return Number.isFinite(num) ? num : undefined;
  }
  return undefined;
}

export async function verifySlipWithGeminiVision(
  input: SlipVerifyInput,
  slipHash: string,
  fetchFn: typeof fetch = fetch,
  now: Date = new Date()
): Promise<SlipVerifyResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { status: "PENDING_MANUAL", provider: "manual", slipHash, transRef: input.transRef?.trim() || null };
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
  const { mimeType, base64 } = splitDataUrl(input.slipBase64);
  const startedMs = Date.now();
  const fallbackRef = input.transRef?.trim() || null;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchFn(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: SLIP_VISION_PROMPT }, { inlineData: { mimeType, data: base64 } }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 2048, responseMimeType: "application/json" },
      }),
    });
    if (!res.ok) {
      return {
        status: "PENDING_MANUAL",
        provider: "gemini",
        slipHash,
        transRef: fallbackRef,
        reason: "ระบบ AI ตรวจสลิปขัดข้องชั่วคราว ส่งต่อให้แอดมินตรวจสอบ",
      };
    }

    const body = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: unknown;
    };
    const counts = extractGeminiUsageMetadata(body.usageMetadata);
    if (counts) {
      await recordServerAiUsage({
        category: "SLIP_VERIFY",
        feature: "SLIP_VERIFY",
        channel: input.usageCtx?.channel ?? "WEB",
        model,
        counts,
        userId: input.usageCtx?.userId,
        customerName: input.usageCtx?.customerName,
        referenceLabel: input.usageCtx?.referenceLabel,
        latencyMs: Date.now() - startedMs,
      });
    }

    const rawText = body.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const validated = geminiSlipJsonSchema.safeParse(JSON.parse(rawText.replace(/```json|```/gi, "").trim()));
    if (!validated.success) {
      return {
        status: "PENDING_MANUAL",
        provider: "gemini",
        slipHash,
        transRef: fallbackRef,
        reason: "รูปแบบข้อมูลที่ AI อ่านได้ไม่สมบูรณ์ ส่งต่อให้แอดมินตรวจสอบแล้วครับ",
      };
    }

    const parsed = validated.data;
    const transRef = parsed.refNumber?.trim() || fallbackRef;

    if (!parsed.isSlip) {
      return { status: "REJECTED", provider: "gemini", slipHash, transRef, reason: "ภาพที่ส่งมาไม่ใช่สลิปโอนเงิน กรุณาแนบภาพสลิปจากแอปธนาคาร" };
    }
    if (!parsed.confidence || parsed.confidence === "low") {
      return { status: "PENDING_MANUAL", provider: "gemini", slipHash, transRef, reason: "ภาพสลิปไม่คมชัดพอสำหรับตรวจอัตโนมัติ ส่งต่อให้แอดมินตรวจสอบแล้วครับ" };
    }

    const transferAt =
      parseSlipTransferDateTime(parsed.transferDateTime) ??
      parseSlipTransferDateTime(parsed.transferDateRaw);
    const check = validateParsedSlipFields({
      amount: parseAmountValue(parsed.amount),
      expectedAmountBaht: input.expectedAmountBaht,
      receiver: { proxyValue: parsed.receiverAccount, displayName: parsed.receiver },
      expectedPromptPayId: input.expectedPromptPayId,
      expectedPromptPayName: input.expectedPromptPayName,
      expectedReceivers: input.expectedReceivers,
      transferAt,
      requireTransferTime: true,
      orderCreatedAt: input.orderCreatedAt,
      allowPreOrderTransfer: input.allowPreOrderTransfer,
      now,
    });
    if (!check.ok) {
      return { status: check.status, provider: "gemini", slipHash, transRef, transferAt: check.transferAt, reason: check.reason };
    }

    return { status: "VERIFIED", provider: "gemini", slipHash, transRef, transferAt: check.transferAt };
  } catch {
    return {
      status: "PENDING_MANUAL",
      provider: "gemini",
      slipHash,
      transRef: fallbackRef,
      reason: "ไม่สามารถอ่านสลิปอัตโนมัติได้ ส่งต่อให้แอดมินตรวจสอบแล้วครับ",
    };
  }
}
