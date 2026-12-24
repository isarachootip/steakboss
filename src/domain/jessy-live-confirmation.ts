import type { LiveMissingField } from "./jessy-live-order-state";
import type { LiveTranscriptItem } from "./jessy-live-transcript";

export const LIVE_CONFIRMATION_FALLBACK_DELAY_MS = 3_500;
export const LIVE_PREPARING_QR_STEP_DELAY_MS = 900;

export const CREATING_ORDER_JESSY_MESSAGE =
  "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่ค่ะ...";

export type VoiceOrderProgressPhase =
  | "IDLE"
  | "NEEDS_INFO"
  | "CREATING_ORDER"
  | "PREPARING_QR"
  | "CREATED"
  | "ERROR";

export type VoiceOrderSubmitSource = "TOOL" | "MANUAL" | "AUTO_GUARD";

export interface VoiceOrderProgressState {
  phase: VoiceOrderProgressPhase;
  missingFields: LiveMissingField[];
  errorMessage: string | null;
}

export function createInitialVoiceOrderProgress(): VoiceOrderProgressState {
  return {
    phase: "IDLE",
    missingFields: [],
    errorMessage: null,
  };
}

export const MISSING_FIELD_LABELS: Record<LiveMissingField, string> = {
  ITEMS: "รายการสินค้า",
  DELIVERY_METHOD: "วิธีจัดส่ง",
  CUSTOMER_NAME: "ชื่อผู้รับ",
  CUSTOMER_PHONE: "เบอร์โทร 10 หลัก",
  ADDRESS: "ที่อยู่จัดส่ง",
  POSTAL_CODE: "รหัสไปรษณีย์ 5 หลัก",
};

function normalizeThaiSpeech(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/ยืน\s*ยัน/g, "ยืนยัน")
    .replace(/ยืน\s*หยัด/g, "ยืนยัน")
    .replace(/สั่ง\s+เลย/g, "สั่งเลย")
    .replace(/ตก\s+ลง/g, "ตกลง")
    .replace(/เอา\s+เลย/g, "เอาเลย")
    .replace(/โอ\s+เค/g, "โอเค");
}

const JESSY_CONFIRM_PATTERNS: RegExp[] = [
  /ยืนยัน.*สั่ง/,
  /สั่งเลย(?:นะ|ไหม|มั้ย|เลย)/,
  /สรุป.*(?:ยอดสุทธิ|รวม).*(?:ยืนยัน|สั่งเลย|พร้อมเพย์)/,
  /ยืนยัน(?:ออเดอร์|คำสั่งซื้อ|รายการ)/,
];

const USER_REJECT_OR_EDIT_PATTERN =
  /ไม่(?:ยืนยัน|สั่ง|เอา|ใช่|ต้อง)|ยังก่อน|ยังไม่|เดี๋ยวก่อน|รอแป๊บ|ยกเลิก|เปลี่ยน|แก้ไข|เพิ่ม|ลด|ลบ|เอาออก|ขอถาม|เท่าไหร่|กี่บาท|เบอร์โทร|ที่อยู่ร้าน|\?/;

const USER_STRONG_CONFIRM_PATTERN =
  /ยืนยัน|สั่งเลย|สั่งซื้อเลย|ตกลง|เอาเลย|โอเค|ok\b|okay\b|confirm\b|yes\b|ได้เลย|จัดเลย|เปิดออเดอร์/;

const USER_SHORT_POLITE_CONFIRM_PATTERN =
  /^(?:ครับ|ค่ะ|คะ|จ้า|จ้ะ|ได้ครับ|ได้ค่ะ|ใช่ครับ|ใช่ค่ะ|ครับผม|ค่ะผม|คับ|คร้าบ)$/;

export function isJessyAskingForConfirmation(text: string): boolean {
  const normalized = normalizeThaiSpeech(text);
  if (!normalized) return false;
  return JESSY_CONFIRM_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isUserConfirmingOrder(text: string): boolean {
  const normalized = normalizeThaiSpeech(text);
  if (!normalized) return false;
  if (USER_REJECT_OR_EDIT_PATTERN.test(normalized)) return false;
  if (USER_STRONG_CONFIRM_PATTERN.test(normalized)) return true;
  return USER_SHORT_POLITE_CONFIRM_PATTERN.test(normalized);
}

export function shouldTriggerClientConfirmationFallback(params: {
  transcript: readonly LiveTranscriptItem[];
  itemCount: number;
  hasCreatedOrder: boolean;
  isSubmitting: boolean;
}): boolean {
  if (params.itemCount <= 0 || params.hasCreatedOrder || params.isSubmitting) {
    return false;
  }

  let lastUserIdx = -1;
  for (let i = params.transcript.length - 1; i >= 0; i -= 1) {
    const item = params.transcript[i];
    if (!item || item.speaker === "SYSTEM") continue;
    if (item.speaker === "JESSY") {
      // Jessy already replied after the user's latest message
      return false;
    }
    if (item.speaker === "USER") {
      lastUserIdx = i;
      break;
    }
  }

  if (lastUserIdx <= 0) return false;
  const userMsg = params.transcript[lastUserIdx];
  if (!userMsg || !isUserConfirmingOrder(userMsg.text)) return false;

  for (let i = lastUserIdx - 1; i >= 0; i -= 1) {
    const item = params.transcript[i];
    if (!item || item.speaker === "SYSTEM") continue;
    if (item.speaker === "JESSY") {
      return isJessyAskingForConfirmation(item.text);
    }
    if (item.speaker === "USER") continue;
  }

  return false;
}
