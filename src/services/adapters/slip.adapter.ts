import crypto from "node:crypto";
import { parseSlipTransferDateTime } from "@/domain/slip-datetime";
import {
  normalizeSlipVerifyMode,
  resolveSlipVerifyEngine,
  validateParsedSlipFields,
  type ExpectedPromptPayReceiver,
  type SlipReceiverObserved,
  type SlipVerifyMode,
} from "@/domain/slip-verifier";
import { verifySlipWithGeminiVision } from "./gemini-slip.adapter";
import type { ServerAiUsageContext } from "../ai-usage-recorder.service";

export interface SlipVerifyInput {
  slipBase64: string;
  expectedAmountBaht: number;
  expectedPromptPayId: string;
  expectedPromptPayName: string;
  expectedReceivers?: ExpectedPromptPayReceiver[];
  orderCreatedAt?: Date;
  allowPreOrderTransfer?: boolean;
  slipVerifyMode?: SlipVerifyMode;
  transRef?: string;
  usageCtx?: ServerAiUsageContext;
}

export interface SlipVerifyResult {
  status: "VERIFIED" | "PENDING_MANUAL" | "REJECTED";
  provider: string;
  slipHash: string;
  transRef: string | null;
  transferAt?: Date | null;
  reason?: string;
}

interface ParsedExternalSlip {
  transRef: string | null;
  amount: number | undefined;
  transferAt: Date | null;
  receiver: SlipReceiverObserved;
}

export function computeSlipHash(slipBase64: string): string {
  return crypto.createHash("sha256").update(slipBase64).digest("hex");
}

function decodeBase64ToBlob(dataUrl: string): { blob: Blob; filename: string } {
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  const mime = match ? match[1]! : "image/jpeg";
  const rawBase64 = match ? match[2]! : dataUrl;
  const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
  return { blob: new Blob([Buffer.from(rawBase64, "base64")], { type: mime }), filename: `slip.${ext}` };
}

function strVal(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function extractParsedSlip(payload: Record<string, unknown>): ParsedExternalSlip | null {
  const data = (payload.data as Record<string, unknown> | undefined) ?? payload;
  if (!data || typeof data !== "object") return null;

  const rawAmount = data.amount;
  const amount =
    typeof rawAmount === "number"
      ? rawAmount
      : typeof rawAmount === "object" && rawAmount !== null && typeof (rawAmount as Record<string, unknown>).amount === "number"
        ? ((rawAmount as Record<string, unknown>).amount as number)
        : undefined;
  const transRef = strVal(data.transRef);
  const rec = (data.receiver as Record<string, unknown> | undefined) ?? {};
  const acc = (rec.account as Record<string, unknown> | undefined) ?? {};
  const proxy = (acc.proxy as Record<string, unknown> | undefined) ?? (rec.proxy as Record<string, unknown> | undefined) ?? {};
  const bank = (acc.bank as Record<string, unknown> | undefined) ?? {};
  const nameObj = (acc.name as Record<string, unknown> | undefined) ?? {};
  const rawDateTime =
    strVal(data.transTimestamp) ??
    strVal(data.date) ??
    (strVal(data.transDate) && strVal(data.transTime)
      ? `${strVal(data.transDate)} ${strVal(data.transTime)}`
      : null);

  if (amount === undefined && !transRef) return null;
  return {
    transRef,
    amount,
    transferAt: parseSlipTransferDateTime(rawDateTime),
    receiver: {
      proxyValue: strVal(proxy.account) ?? strVal(proxy.value),
      accountValue: strVal(bank.account) ?? strVal(acc.value),
      displayName: strVal(rec.displayName) ?? strVal(nameObj.th),
      name: strVal(rec.name) ?? strVal(nameObj.en),
    },
  };
}

export async function verifySlipWithAdapter(input: SlipVerifyInput): Promise<SlipVerifyResult> {
  const slipHash = computeSlipHash(input.slipBase64);
  const apiUrl = process.env.SLIP_VERIFY_API_URL?.trim();
  const apiKey = process.env.SLIP_VERIFY_API_KEY?.trim();
  const engine = resolveSlipVerifyEngine({
    mode: normalizeSlipVerifyMode(input.slipVerifyMode),
    envProvider: process.env.SLIP_VERIFY_PROVIDER,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    hasExternalApi: Boolean(apiUrl && apiKey),
    disableAutoGeminiInTest: process.env.VITEST === "true",
  });

  if (engine === "gemini") return verifySlipWithGeminiVision(input, slipHash);
  if (engine === "manual" || !apiUrl || !apiKey) {
    return { status: "PENDING_MANUAL", provider: "manual", slipHash, transRef: input.transRef?.trim() || null };
  }

  try {
    const { blob, filename } = decodeBase64ToBlob(input.slipBase64);
    const fd = new FormData();
    fd.append(engine === "slipok" ? "files" : "file", blob, filename);
    if (engine === "slipok") {
      fd.append("log", "true");
      fd.append("amount", String(input.expectedAmountBaht));
    }

    const headers: Record<string, string> =
      engine === "slipok" ? { "x-authorization": apiKey } : { Authorization: `Bearer ${apiKey}` };
    const res = await fetch(apiUrl, { method: "POST", headers, body: fd });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const fallbackRef = input.transRef?.trim() || null;

    if (!res.ok) {
      const msg = typeof json.message === "string" ? json.message : "";
      if (res.status >= 500 || res.status === 429) {
        return { status: "PENDING_MANUAL", provider: engine, slipHash, transRef: fallbackRef, reason: "ระบบตรวจสลิปขัดข้องชั่วคราว ส่งต่อให้แอดมินตรวจสอบ" };
      }
      return { status: "REJECTED", provider: engine, slipHash, transRef: fallbackRef, reason: msg || "ไม่พบข้อมูลสลิปที่ถูกต้อง กรุณาตรวจสอบรูปภาพและลองใหม่" };
    }

    const parsed = extractParsedSlip(json);
    if (!parsed) {
      return { status: "REJECTED", provider: engine, slipHash, transRef: fallbackRef, reason: "ไม่สามารถอ่านข้อมูล QR บนสลิปได้ กรุณาแนบสลิปฉบับเต็มจากแอปธนาคาร" };
    }

    const transRef = parsed.transRef ?? fallbackRef;
    const check = validateParsedSlipFields({
      amount: parsed.amount,
      expectedAmountBaht: input.expectedAmountBaht,
      receiver: parsed.receiver,
      expectedPromptPayId: input.expectedPromptPayId,
      expectedPromptPayName: input.expectedPromptPayName,
      expectedReceivers: input.expectedReceivers,
      transferAt: parsed.transferAt,
      requireTransferTime: false,
      orderCreatedAt: input.orderCreatedAt,
      allowPreOrderTransfer: input.allowPreOrderTransfer,
    });
    if (!check.ok) {
      return { status: check.status, provider: engine, slipHash, transRef, transferAt: check.transferAt, reason: check.reason };
    }

    return { status: "VERIFIED", provider: engine, slipHash, transRef, transferAt: check.transferAt };
  } catch {
    return { status: "PENDING_MANUAL", provider: engine, slipHash, transRef: input.transRef?.trim() || null, reason: "เชื่อมต่อระบบตรวจสลิปไม่สำเร็จ ส่งต่อให้แอดมินตรวจสอบ" };
  }
}
