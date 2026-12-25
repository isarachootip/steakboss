export const ORDER_STATUSES = [
  "PENDING_APPROVAL",
  "PENDING_PAYMENT",
  "SLIP_SUBMITTED",
  "CONFIRMED",
  "PAID",
  "PACKING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_APPROVAL: "รออนุมัติสั่งซื้อ",
  PENDING_PAYMENT: "รอชำระเงิน",
  SLIP_SUBMITTED: "รอตรวจสอบสลิป",
  CONFIRMED: "ยืนยันออเดอร์ (ปลายทาง)",
  PAID: "ชำระเงินแล้ว",
  PACKING: "แพ็คลงกล่องเย็น",
  SHIPPED: "ส่งออกแล้ว",
  DELIVERED: "จัดส่งสำเร็จ",
  CANCELLED: "ยกเลิก",
};

const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_APPROVAL: ["PENDING_PAYMENT", "CANCELLED"],
  PENDING_PAYMENT: ["SLIP_SUBMITTED", "CANCELLED"],
  SLIP_SUBMITTED: ["PAID", "PENDING_PAYMENT", "CANCELLED"],
  CONFIRMED: ["PACKING", "SHIPPED", "DELIVERED", "CANCELLED"],
  PAID: ["PACKING", "SHIPPED", "DELIVERED", "CANCELLED"],
  PACKING: ["SHIPPED", "DELIVERED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const CUSTOMER_CANCELLABLE_STATUSES: readonly OrderStatus[] = [
  "PENDING_APPROVAL",
  "PENDING_PAYMENT",
];

export function isPaymentMethodAllowedForChannel(
  _channel: "WEB" | "LINE",
  paymentMethod: "PROMPTPAY" | "COD"
): boolean {
  return paymentMethod === "PROMPTPAY";
}

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function canCustomerCancelOrder(status: string): boolean {
  if (!isOrderStatus(status)) return false;
  return CUSTOMER_CANCELLABLE_STATUSES.includes(status);
}

export function canAdminCancelOrder(status: string, role: string): boolean {
  if (role !== "OWNER" && role !== "ADMIN") return false;
  if (!isOrderStatus(status) || status === "CANCELLED") return false;
  return canTransitionOrder(status, "CANCELLED");
}

export function verifyCustomerOrderAccess(params: {
  orderUserId: string | null;
  orderPhone: string;
  sessionUserId?: string | null;
  sessionUserPhone?: string | null;
  phoneLast4?: string | null;
}): boolean {
  if (params.sessionUserId && params.orderUserId && params.sessionUserId === params.orderUserId) {
    return true;
  }
  const normalizedOrderPhone = normalizePhone(params.orderPhone);
  if (params.sessionUserPhone) {
    const normalizedMemberPhone = normalizePhone(params.sessionUserPhone);
    if (normalizedMemberPhone.length >= 9 && normalizedMemberPhone === normalizedOrderPhone) {
      return true;
    }
  }
  const cleanLast4 = (params.phoneLast4 ?? "").trim();
  if (/^\d{4}$/.test(cleanLast4) && normalizedOrderPhone.length >= 4) {
    return normalizedOrderPhone.slice(-4) === cleanLast4;
  }
  return false;
}

export function shouldReleaseStockOnCancel(from: OrderStatus): boolean {
  return from !== "CANCELLED" && from !== "DELIVERED" && from !== "PENDING_APPROVAL";
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("66") && digits.length === 11) {
    return "0" + digits.slice(2);
  }
  return digits;
}

export function buildOrderPaymentShareMessage(
  orderNo: string,
  totalBaht: number,
  payUrl: string
): string {
  const formattedTotal = totalBaht.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `สรุปคำสั่งซื้อ SteakBoss เลขที่ ${orderNo}\nยอดชำระ ${formattedTotal} บาท\nชำระผ่าน QR พร้อมเพย์และแนบสลิปได้ที่ลิงก์นี้ครับ:\n${payUrl}`;
}

export function generateOrderNo(now: Date = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[bytes[i]! % alphabet.length];
  }
  return `SB${yy}${mm}${dd}-${suffix}`;
}
