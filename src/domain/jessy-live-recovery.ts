import {
  getMissingLiveOrderFields,
  type LiveMissingField,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

export const MAX_LIVE_AUTO_RECOVERY_ATTEMPTS = 4;
export const PROACTIVE_ROLLOVER_AGE_MS = 120_000; // 2 minutes (before ~3-min native-audio drift)
export const PROACTIVE_ROLLOVER_PROMPT_TOKENS = 15_000; // well before 24k compression cliff

const FOREIGN_ONLY_NOISE_RE =
  /[\u0400-\u04FF\u0590-\u06FF\u0900-\u097F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/;
const VALID_THAI_LATIN_DIGIT_RE = /[\u0E00-\u0E7FA-Za-z0-9]/;
const FATAL_CLOSE_REASON_RE = /quota|exhausted|429|billing|api key|auth|token|permission|403|401/i;

const MISSING_FIELD_LABEL: Record<LiveMissingField, string> = {
  ITEMS: "เมนูและจำนวนสินค้า",
  DELIVERY_METHOD: "วิธีรับสินค้า (ส่งรถเย็น หรือ รับเองหน้าร้าน)",
  CUSTOMER_NAME: "ชื่อผู้รับ",
  CUSTOMER_PHONE: "เบอร์โทรติดต่อ",
  ADDRESS: "ที่อยู่จัดส่ง",
  POSTAL_CODE: "รหัสไปรษณีย์ 5 หลัก",
};

export function isPureForeignScriptNoise(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return FOREIGN_ONLY_NOISE_RE.test(trimmed) && !VALID_THAI_LATIN_DIGIT_RE.test(trimmed);
}

export function isFatalLiveCloseReason(ev: { code?: number; reason?: string }): boolean {
  const reason = (ev.reason ?? "").trim();
  return FATAL_CLOSE_REASON_RE.test(reason);
}

export function shouldTriggerProactiveRollover(params: {
  socketAgeMs: number;
  lastPromptTokens: number;
}): boolean {
  return (
    params.socketAgeMs >= PROACTIVE_ROLLOVER_AGE_MS ||
    params.lastPromptTokens >= PROACTIVE_ROLLOVER_PROMPT_TOKENS
  );
}

export function hasResumableLiveSession(
  state: LiveVoiceOrderState,
  transcript: LiveTranscriptItem[]
): boolean {
  if (state.items.length > 0) return true;
  if (state.deliveryMethod !== null) return true;
  if (state.addressText.trim() || state.postalCode.trim() || state.couponCode.trim() || state.note.trim()) {
    return true;
  }
  return transcript.some(
    (m) => (m.speaker === "USER" || m.speaker === "JESSY") && !isPureForeignScriptNoise(m.text)
  );
}

function buildNextStepDirective(state: LiveVoiceOrderState): string {
  const missing = getMissingLiveOrderFields(state);
  if (missing.length === 0) {
    return 'ข้อมูลครบแล้ว เหลือแค่ทวนรายการและยอดสุทธิสั้นๆ 1 ประโยคแล้วถามยืนยันสั่งซื้อ (หากลูกค้ายืนยันแล้วให้เรียก submit_confirmed_order พร้อมพูดทันทีว่า "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่ค่ะ")';
  }
  const labels = missing.map((f) => MISSING_FIELD_LABEL[f]).join(", ");
  return `ข้อมูลที่ยังขาด: ${labels} — ถามรวบเฉพาะส่วนที่ยังขาดให้ตอบสั้นๆ จบไว ห้ามถามซ้ำข้อมูลที่มีแล้ว`;
}

function buildStateSummaryBlock(
  state: LiveVoiceOrderState,
  catalog: LiveCatalogItem[],
  recentTranscript?: LiveTranscriptItem[]
): { itemSummary: string; deliveryLine: string; nextStepLine: string; recentLine: string } {
  const byId = new Map(catalog.map((item) => [item.id, item]));

  const itemSummary =
    state.items.length > 0
      ? state.items
          .map((item) => {
            const product = byId.get(item.productId);
            const label = product ? product.name : item.productId;
            return `- ${label} (${item.productId}) จำนวน ${item.quantity} แพ็ค`;
          })
          .join("\n")
      : "ยังไม่มีสินค้าในตะกร้า";

  const deliveryParts: string[] = [];
  if (state.deliveryMethod === "COLD_CHAIN") {
    deliveryParts.push("วิธีรับสินค้า: ส่งรถเย็น");
  } else if (state.deliveryMethod === "FACTORY_PICKUP") {
    deliveryParts.push("วิธีรับสินค้า: รับเองหน้าร้าน");
  }
  if (state.customerName) deliveryParts.push(`ชื่อผู้รับ: ${state.customerName}`);
  if (state.customerPhone) deliveryParts.push(`เบอร์โทร: ${state.customerPhone}`);
  if (state.addressText) deliveryParts.push(`ที่อยู่: ${state.addressText}`);
  if (state.postalCode) deliveryParts.push(`รหัสไปรษณีย์: ${state.postalCode}`);
  if (state.couponCode) deliveryParts.push(`โค้ดส่วนลด: ${state.couponCode}`);
  if (state.note) deliveryParts.push(`หมายเหตุ: ${state.note}`);

  const deliveryLine =
    deliveryParts.length > 0 ? deliveryParts.join(" | ") : "ยังไม่ได้ระบุข้อมูลจัดส่ง";

  const recentTurns = (recentTranscript ?? [])
    .filter(
      (m) =>
        (m.speaker === "USER" || m.speaker === "JESSY") &&
        !isPureForeignScriptNoise(m.text)
    )
    .slice(-6)
    .map((m) => `${m.speaker === "USER" ? "ลูกค้า" : "น้อง Jessy"}: ${m.text.slice(0, 160)}`);
  const recentLine = recentTurns.length > 0 ? recentTurns.join("\n") : "";

  return {
    itemSummary,
    deliveryLine,
    nextStepLine: buildNextStepDirective(state),
    recentLine,
  };
}

export function buildLiveResumeContext(
  state: LiveVoiceOrderState,
  catalog: LiveCatalogItem[],
  recentTranscript?: LiveTranscriptItem[]
): string {
  const { itemSummary, deliveryLine, nextStepLine, recentLine } = buildStateSummaryBlock(
    state,
    catalog,
    recentTranscript
  );
  return [
    `สถานะตะกร้าปัจจุบัน (ห้ามถามซ้ำ):\n${itemSummary}`,
    `ข้อมูลจัดส่งที่เก็บแล้ว (ห้ามถามซ้ำ): ${deliveryLine}`,
    `ขั้นตอนถัดไปทันที: ${nextStepLine}`,
    ...(recentLine ? [`บทสนทนาล่าสุด:\n${recentLine}`] : []),
  ].join("\n");
}

export function buildLiveOrderResumePrompt(
  state: LiveVoiceOrderState,
  catalog: LiveCatalogItem[],
  recentTranscript?: LiveTranscriptItem[],
  pendingUserMessage?: string
): string {
  const resumeCtx = buildLiveResumeContext(state, catalog, recentTranscript);
  const userMsg = pendingUserMessage?.trim();
  const tailInstruction = userMsg
    ? `ลูกค้าเพิ่งส่งข้อความต่อว่า: "${userMsg}" — ตอบรับและทำตามข้อความนี้ต่อจากจุดเดิมทันทีแบบสั้นกระชับ (ห้ามทักทายเริ่มใหม่)`
    : "ต่อบทสนทนาจากจุดเดิมทันทีแบบสั้น 1–2 ประโยค (ห้ามทักทายเริ่มใหม่ ห้ามถามข้อมูลที่มีแล้ว) ถามรวบเฉพาะขั้นตอนถัดไปที่ขาดได้เลยค่ะ";

  return [
    "ระบบเชื่อมต่อสายใหม่ต่อจากเดิมเรียบร้อยแล้ว (ห้ามทักทายเริ่มใหม่เด็ดขาด)",
    resumeCtx,
    tailInstruction,
  ].join("\n");
}

export function buildLiveSilentHandoffPrompt(
  state: LiveVoiceOrderState,
  catalog: LiveCatalogItem[],
  recentTranscript?: LiveTranscriptItem[]
): string {
  const resumeCtx = buildLiveResumeContext(state, catalog, recentTranscript);
  return [
    "นี่คือข้อมูลบริบทเดิมของลูกค้าที่คุยค้างไว้ (อย่าทักทายซ้ำและอย่าขอโทษ ให้รอฟังคำพูดหรือข้อความถัดไปของลูกค้าแล้วคุยต่อจากเดิมทันที)",
    resumeCtx,
  ].join("\n");
}
