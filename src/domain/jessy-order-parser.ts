import { normalizePhone } from "@/domain/order";
import type {
  JessyAiDecision,
  JessyDeliveryMethod,
  JessyItemOp,
  JessyOrderDraft,
} from "@/schemas/jessy-order.schema";

export interface CatalogMatchItem {
  id: string;
  name: string;
  categoryName: string;
}

export interface SavedCustomerAddress {
  recipientName: string;
  phone: string;
  addressLine: string;
  postalCode: string;
}

const INFO_ONLY_REGEX =
  /^(ดูเมนู|เมนู|โปรโมชั่น|โปรโมชัน|ค่าส่ง|ค่าขนส่ง|ติดตาม|สถานะ|พัสดุ|วิธีปรุง|จ่ายเงินยังไง|โอนยังไง)/i;
const BARE_MENU_BROWSE_REGEX = /^(สั่งซื้อ|สั่งสินค้า)$/i;
const ORDER_START_REGEX =
  /(ขอสั่ง|อยากสั่ง|สั่งซื้อ|สั่งสเต[๊็]?ก|สั่งอาหาร|สั่งเพิ่ม|เอา.*(ซอง|แพ็ค|แพ็ก|ชิ้น|ชุด|เซ็ต)|รับ.*(ซอง|แพ็ค|แพ็ก))/i;
const CONFIRM_REGEX =
  /^(ยืนยัน|ยืนยันสั่ง|ยืนยันสั่งซื้อ|ยืนยันออเดอร์|ตกลง|คอนเฟิร์ม|สั่งเลย|เอาเลย|โอเค|ok|confirm)/i;
const CANCEL_REGEX = /(ยกเลิก|ล้างตะกร้า|ไม่เอาแล้ว|เริ่มใหม่|cancel)/i;
const SAVED_ADDR_REGEX = /(ที่อยู่เดิม|ใช้ที่อยู่เดิม|ส่งที่เดิม|ที่เดิมเลย)/i;
const PICKUP_REGEX = /(รับเอง|ไปรับเอง|หน้าร้าน|รับที่ร้าน|รามอินทรา)/i;
const COLD_CHAIN_REGEX = /(ส่งรถเย็น|จัดส่ง|ส่งบ้าน|ส่งที่อยู่|ส่งถึงบ้าน|ส่งให้หน่อย)/i;

const THAI_NUMBERS: Array<[RegExp, string]> = [
  [/สิบ/g, "10"],
  [/เก้า/g, "9"],
  [/แปด/g, "8"],
  [/เจ็ด/g, "7"],
  [/หก/g, "6"],
  [/ห้า/g, "5"],
  [/สี่/g, "4"],
  [/สาม/g, "3"],
  [/สอง/g, "2"],
  [/หนึ่ง/g, "1"],
];

function normalizeThaiDigits(text: string): string {
  let out = text;
  for (const [pattern, digit] of THAI_NUMBERS) {
    out = out.replace(pattern, ` ${digit} `);
  }
  return out.replace(/\s+/g, " ").trim();
}

export function isExplicitOrderIntentText(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  if (BARE_MENU_BROWSE_REGEX.test(clean)) return false;
  if (INFO_ONLY_REGEX.test(clean) && !/(ซอง|แพ็ค|แพ็ก|ชิ้น|ชุด|เซ็ต|\d+)/.test(clean)) {
    return false;
  }
  if (/สั่งยังไง|สั่งซื้อยังไง|วิธีสั่ง/.test(clean)) return false;
  return ORDER_START_REGEX.test(clean);
}

function extractPhoneFromText(text: string): string | null {
  const match = text.match(/0\d{1,2}[-\s]?\d{3}[-\s]?\d{4}/);
  if (!match) return null;
  const digits = normalizePhone(match[0]);
  return digits.length >= 9 && digits.length <= 10 ? digits : null;
}

function extractPostalCodeFromText(text: string, phoneFound: string | null): string | null {
  const cleaned = phoneFound ? text.replace(/0\d{1,2}[-\s]?\d{3}[-\s]?\d{4}/g, " ") : text;
  const match = cleaned.match(/\b([1-9]\d{4})\b/);
  return match?.[1] ?? null;
}

function extractProductOpsFromText(text: string, catalog: CatalogMatchItem[]): JessyItemOp[] {
  const norm = normalizeThaiDigits(text.toLowerCase());
  const ops: JessyItemOp[] = [];
  const matchedIds = new Set<string>();

  for (const item of catalog) {
    const tokens = item.name
      .toLowerCase()
      .replace(/\(.*?\)/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !/^(kp|kb|sb|สเต[๊็]?ก)$/.test(t));

    const hitToken = tokens.find((t) => norm.includes(t));
    if (!hitToken || matchedIds.has(item.id)) continue;

    const idx = norm.indexOf(hitToken);
    const windowAfter = norm.slice(idx, idx + 48);
    const qtyMatch = windowAfter.match(/(\d{1,3})\s*(ซอง|แพ็ค|แพ็ก|ชิ้น|ชุด|เซ็ต)?/);
    const quantity = qtyMatch?.[1] ? Math.max(1, Math.min(500, Number(qtyMatch[1]))) : 1;

    matchedIds.add(item.id);
    ops.push({ action: "ADD", productId: item.id, quantity });
  }
  return ops;
}

export function extractDeterministicDecision(params: {
  text: string;
  draft: JessyOrderDraft | null;
  catalog: CatalogMatchItem[];
  savedAddress?: SavedCustomerAddress | null;
}): JessyAiDecision | null {
  const clean = params.text.trim();
  if (!clean) return null;

  if (params.draft && CANCEL_REGEX.test(clean)) {
    return { intent: "CANCEL_DRAFT", itemOps: [] };
  }
  if (params.draft?.stage === "AWAITING_CONFIRM" && CONFIRM_REGEX.test(clean)) {
    return { intent: "CONFIRM_ORDER", itemOps: [] };
  }

  const itemOps = extractProductOpsFromText(clean, params.catalog);
  const phone = extractPhoneFromText(clean);
  const postalCode = extractPostalCodeFromText(clean, phone);
  const useSavedAddress = Boolean(params.savedAddress && SAVED_ADDR_REGEX.test(clean));

  let deliveryMethod: JessyDeliveryMethod | null = null;
  if (PICKUP_REGEX.test(clean)) deliveryMethod = "FACTORY_PICKUP";
  else if (COLD_CHAIN_REGEX.test(clean)) deliveryMethod = "COLD_CHAIN";

  const hasOrderSignal =
    itemOps.length > 0 ||
    isExplicitOrderIntentText(clean) ||
    Boolean(params.draft && (phone || postalCode || deliveryMethod || useSavedAddress));

  if (!hasOrderSignal && !params.draft) return null;

  let customerName: string | null = null;
  let addressText: string | null = null;

  if (params.draft && itemOps.length === 0 && !useSavedAddress) {
    const looksLikeAddress =
      Boolean(postalCode) ||
      /(หมู่|ซอย|ซ\.|ถนน|ถ\.|แขวง|เขต|ตำบล|ต\.|อำเภอ|อ\.|จังหวัด|จ\.|กทม|บ้านเลขที่|\d+\/\d+)/.test(
        clean
      );
    if (looksLikeAddress) {
      addressText = clean.replace(/0\d{1,2}[-\s]?\d{3}[-\s]?\d{4}/g, "").trim();
      if (!deliveryMethod && !params.draft.deliveryMethod) deliveryMethod = "COLD_CHAIN";
    } else if (!params.draft.customerName && !phone && !deliveryMethod && clean.length <= 60) {
      customerName = clean.replace(/^(ชื่อ|ผมชื่อ|หนูชื่อ|ดิฉันชื่อ)\s*/i, "").trim();
    }
  }

  return {
    intent: "ORDER_UPDATE",
    itemOps,
    ...(deliveryMethod ? { deliveryMethod } : {}),
    ...(useSavedAddress ? { useSavedAddress: true } : {}),
    ...(customerName ? { customerName } : {}),
    ...(phone ? { customerPhone: phone } : {}),
    ...(addressText ? { addressText } : {}),
    ...(postalCode ? { postalCode } : {}),
  };
}
