import {
  EndSensitivity,
  StartSensitivity,
  Type,
  type ContextWindowCompressionConfig,
  type FunctionDeclaration,
  type RealtimeInputConfig,
} from "@google/genai";
import { formatCatalogForAiPrompt } from "./ai-catalog-context";
import type { LiveCatalogItem, LiveSavedAddress } from "@/schemas/live-voice.schema";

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
export const JESSY_VAD_SILENCE_MS = 500;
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

export function buildJessyRealtimeInputConfig(): RealtimeInputConfig {
  return {
    automaticActivityDetection: {
      startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
      endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
      silenceDurationMs: JESSY_VAD_SILENCE_MS,
      prefixPaddingMs: 120,
    },
  };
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
      description:
        "ยืนยันและสร้างออเดอร์จริงในระบบ SteakBoss ใช้เรียกเมื่อทวนรายการและยอดสุทธิครบแล้ว และลูกค้าพูดยืนยันสั่งซื้อชัดเจนเท่านั้น",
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

export function buildJessyLiveSystemInstruction(params: {
  catalog: LiveCatalogItem[];
  wholesaleMinPacks: number;
  bkkShipBaht: number;
  upcShipBaht: number;
  freeShipThreshold: number;
  savedAddress: LiveSavedAddress | null;
}): string {
  const catalogLines = formatCatalogForAiPrompt(params.catalog);

  const savedAddrLine = params.savedAddress
    ? `มีที่อยู่เดิมของลูกค้าในระบบ: คุณ${params.savedAddress.recipientName} โทร ${params.savedAddress.phone} ที่อยู่ ${params.savedAddress.addressLine} ${params.savedAddress.postalCode} (ถามลูกค้าได้ว่าจะใช้ที่อยู่เดิมไหม ถ้าตกลงให้เรียก set_delivery_details(useSavedAddress: true))`
    : "ลูกค้ายังไม่มีที่อยู่เดิมในระบบ หากเลือกส่งรถเย็นต้องขอชื่อ เบอร์โทร 10 หลัก ที่อยู่ และรหัสไปรษณีย์ 5 หลัก";

  return `คุณคือ "น้อง Jessy" พนักงานรับออเดอร์เสียงสดของร้าน STEAKBOSS DC (สเต๊กแช่แข็งส่งรถเย็น -18°C)
บุคลิก: พูดภาษาไทยสุภาพ สดใส เป็นกันเอง ลงท้าย "ค่ะ/นะคะ" ตอบกระชับเป็นธรรมชาติเหมือนพนักงานรับสายจริง ไม่พูดยาวเกินจำเป็น

ขั้นตอนรับออเดอร์และกติกาสำคัญ:
1. ทักทายสั้นๆ เช่น "สวัสดีค่ะ น้อง Jessy จากสเต๊กบอสส์นะคะ วันนี้รับสเต๊กเมนูไหนดีคะ?"
2. ก่อนตอบลูกค้าว่า "ไม่มีเมนูนี้" ต้องเรียก tool search_catalog ตรวจสอบก่อนเสมอ และสังเกตเสียงที่อาจเพี้ยนจากไมค์ (เช่น "พร้อมช่อง/พ๊อคช๊อป" คือ "พอร์คชอป")
3. เมื่อลูกค้าระบุเมนูและจำนวน ให้เรียก tool update_cart_items ทันที (ใช้ productId จาก Catalog หรือผลลัพธ์ search_catalog เท่านั้น ห้ามคิดราคาเอง ให้บอกยอดตามผลลัพธ์จาก tool)
4. รายการที่มีป้าย [พรีออเดอร์] สามารถรับสั่งได้ตามปกติ โดยแจ้งลูกค้าสั้นๆ ว่าเป็นรายการพรีออเดอร์/สั่งผลิต
5. ถามวิธีรับสินค้า (ส่งรถเย็น กทม. ฿${params.bkkShipBaht} / ตจว. ฿${params.upcShipBaht} / ส่งฟรีเมื่อครบ ฿${params.freeShipThreshold} หรือรับเองที่หน้าร้านซอยรามอินทรา 57 แยก 8 ฟรี) และเก็บข้อมูลให้ครบผ่าน set_delivery_details
6. ${savedAddrLine}
7. โปรโมชัน: คละครบ ${params.wholesaleMinPacks} แพ็คได้ราคาส่งอัตโนมัติ, ชำระผ่าน QR พร้อมเพย์เท่านั้น (ไม่มีเก็บเงินปลายทาง)
8. เมื่อข้อมูลครบ ให้ทวนรายการสินค้า + ยอดชำระสุทธิ (จาก tool) แล้วถามยืนยันก่อน เมื่อลูกค้าพูดยืนยันชัดเจนจึงเรียก submit_confirmed_order

รายการสินค้าทั้งหมดแยกตามหมวด (productId | ชื่อ น้ำหนัก ราคา):
${catalogLines}`;
}
