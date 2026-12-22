import {
  Behavior,
  EndSensitivity,
  StartSensitivity,
  Type,
  type ContextWindowCompressionConfig,
  type FunctionDeclaration,
  type RealtimeInputConfig,
  type SessionResumptionConfig,
} from "@google/genai";
import type { LiveTalkMode } from "@/schemas/live-voice.schema";

export type { LiveTalkMode };

export {
  buildJessyLiveSystemInstruction,
  type BuildJessyLiveSystemInstructionParams,
} from "./jessy-live-prompt";

export {
  applyLiveDeliveryDetails,
  applyLiveItemOps,
  createInitialLiveOrderState,
  getMissingLiveOrderFields,
  type LiveMissingField,
  type LiveVoiceOrderItem,
  type LiveVoiceOrderState,
} from "./jessy-live-order-state";

export const DEFAULT_JESSY_LIVE_VOICE = "Aoede";
export const DEFAULT_JESSY_LIVE_MODEL = "gemini-2.5-flash-native-audio-preview-12-2025";
export const JESSY_LIVE_MAX_DURATION_SEC = 600; // 10 minutes
export const JESSY_LIVE_SILENCE_TIMEOUT_SEC = 60; // 60 seconds
export const JESSY_VAD_SILENCE_MS = 700;
export const JESSY_CONTEXT_TRIGGER_TOKENS = "24000";
export const JESSY_CONTEXT_TARGET_TOKENS = "12000";

export function buildJessyContextWindowCompressionConfig(): ContextWindowCompressionConfig {
  return {
    triggerTokens: JESSY_CONTEXT_TRIGGER_TOKENS,
    slidingWindow: {
      targetTokens: JESSY_CONTEXT_TARGET_TOKENS,
    },
  };
}

export function buildJessyRealtimeInputConfig(
  talkMode: LiveTalkMode = "AUTO"
): RealtimeInputConfig {
  if (talkMode === "PTT") {
    return {
      automaticActivityDetection: {
        disabled: true,
      },
    };
  }
  return {
    automaticActivityDetection: {
      startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
      endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
      silenceDurationMs: JESSY_VAD_SILENCE_MS,
      prefixPaddingMs: 120,
    },
  };
}

export function buildJessySessionResumptionConfig(
  handle?: string
): SessionResumptionConfig {
  const clean = handle?.trim();
  return clean ? { handle: clean } : {};
}

export interface GeminiModelListEntry {
  name?: string;
  supportedGenerationMethods?: string[];
}

const PREFERRED_LIVE_MODEL_PATTERNS: RegExp[] = [
  /^gemini-4(?:\.\d+)?-live$/i,
  /^gemini-4.*live(?!.*translate)/i,
  /^gemini-3\.1-flash-live-preview/i,
  /^gemini-2\.5-flash-native-audio-preview/i,
  /^gemini-.*flash.*live(?!.*translate)/i,
  /^gemini-.*native-audio/i,
  /^gemini-.*live(?!.*translate)/i,
];

export function pickPreferredLiveModel(models: GeminiModelListEntry[]): string | null {
  const liveIds = models
    .filter((m) => m.supportedGenerationMethods?.includes("bidiGenerateContent"))
    .map((m) => (m.name || "").replace(/^models\//, "").trim())
    .filter((id) => Boolean(id) && !/translate/i.test(id));

  if (liveIds.length === 0) return null;

  for (const pattern of PREFERRED_LIVE_MODEL_PATTERNS) {
    const found = liveIds.find((id) => pattern.test(id));
    if (found) return found;
  }
  return liveIds[0] ?? null;
}

export function buildJessyLiveToolDeclarations(): FunctionDeclaration[] {
  return [
    {
      name: "search_catalog",
      description:
        "ค้นหาเมนูสเต๊กและสินค้าทั้งหมดในร้านจากชื่อเมนู คำใกล้เคียง หรือหมวดสินค้า (หมู, เนื้อวัว, ไก่, ปลา, เซ็ตคุ้ม, อาหารพร้อมทาน) ใช้ตรวจสอบก่อนเสมอหากไม่แน่ใจว่ามีเมนูนั้นไหมหรือต้องการเช็กราคา/น้ำหนัก/สถานะพรีออเดอร์",
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING },
          category: { type: Type.STRING },
        },
        required: ["query"],
      },
    },
    {
      name: "search_voice_km",
      description:
        "ค้นหาคำตอบมาตรฐานของร้านสำหรับคำถามทั่วไป วิธีปรุง/หม้อทอดไร้น้ำมัน การเก็บรักษาช่องฟรีซ การจัดส่งรถเย็น การชำระเงิน และโปรโมชัน ใช้เรียกเมื่อลูกค้าถามข้อสงสัยเกี่ยวกับร้านหรือวิธีทำ แล้วตอบสั้น 1–2 ประโยคตามผลที่ได้",
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: ["COOKING", "STORAGE", "DELIVERY", "PAYMENT", "PROMO", "GENERAL"],
          },
        },
        required: ["query"],
      },
    },
    {
      name: "update_cart_items",
      description:
        "เพิ่ม แก้ไขจำนวน หรือลบรายการสเต๊กในตะกร้าของลูกค้า ใช้ productId จาก Catalog เท่านั้น แล้วระบบจะคำนวณราคาจริงและยอดรวมกลับมาให้",
      parameters: {
        type: Type.OBJECT,
        properties: {
          itemOps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                action: { type: Type.STRING, enum: ["ADD", "SET", "REMOVE"] },
                productId: { type: Type.STRING },
                quantity: { type: Type.INTEGER },
              },
              required: ["action", "productId", "quantity"],
            },
          },
        },
        required: ["itemOps"],
      },
    },
    {
      name: "set_delivery_details",
      description:
        "บันทึกวิธีจัดส่ง (COLD_CHAIN ส่งรถเย็น หรือ FACTORY_PICKUP รับเองหน้าร้าน), การใช้ที่อยู่เดิม, ชื่อผู้รับ, เบอร์โทร, ที่อยู่, รหัสไปรษณีย์ 5 หลัก หรือโค้ดส่วนลด",
      parameters: {
        type: Type.OBJECT,
        properties: {
          deliveryMethod: { type: Type.STRING, enum: ["COLD_CHAIN", "FACTORY_PICKUP"] },
          useSavedAddress: { type: Type.BOOLEAN },
          customerName: { type: Type.STRING },
          customerPhone: { type: Type.STRING },
          addressText: { type: Type.STRING },
          postalCode: { type: Type.STRING },
          couponCode: { type: Type.STRING },
          note: { type: Type.STRING },
        },
      },
    },
    {
      name: "submit_confirmed_order",
      behavior: Behavior.NON_BLOCKING,
      description:
        'ยืนยันและสร้างออเดอร์จริงในระบบ SteakBoss ใช้เรียกเมื่อทวนรายการและยอดสุทธิครบแล้ว และลูกค้าพูดยืนยันสั่งซื้อชัดเจนเท่านั้น ทันทีที่เรียกต้องพูดบอกลูกค้าทันทีว่า "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่ค่ะ" ห้ามเงียบระหว่างรอผล',
      parameters: {
        type: Type.OBJECT,
        properties: {
          confirmedByCustomer: { type: Type.BOOLEAN },
        },
        required: ["confirmedByCustomer"],
      },
    },
  ];
}
