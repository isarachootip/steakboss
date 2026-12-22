import { db } from "@/lib/db";
import { ORDER_STATUS_LABELS, isOrderStatus } from "@/domain/order";
import { getDeliverySlaNote } from "@/domain/shipping";
import { formatBaht } from "@/lib/format";
import { getActivePaymentAccount } from "./payment-account.service";
import {
  buildPromptPayOrderFlexMessage,
  buildSteakbossQuickReply,
  type LineMessagePayload,
} from "./adapters/line-flex";

const DEFAULT_PUBLIC_HTTPS_URL = "https://steakboss.odmfood.online";

export function resolvePublicHttpsBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
  if (configured && configured.startsWith("https://")) {
    return configured;
  }
  return DEFAULT_PUBLIC_HTTPS_URL;
}

export async function buildPromptPayFlexForOrder(params: {
  orderNo: string;
  totalBaht: number;
  deliveryMethod?: string;
  includeQuickReply?: boolean;
}): Promise<LineMessagePayload> {
  const activeAccount = await getActivePaymentAccount();
  const baseUrl = resolvePublicHttpsBaseUrl();
  const encodedNo = encodeURIComponent(params.orderNo);

  const qrImageUrl =
    activeAccount.type === "PROMPTPAY"
      ? `${baseUrl}/api/store/qr/${encodedNo}.png?a=${encodeURIComponent(activeAccount.id)}`
      : activeAccount.qrImageUrl.startsWith("https://")
        ? activeAccount.qrImageUrl
        : activeAccount.qrImageUrl.startsWith("/")
          ? `${baseUrl}${activeAccount.qrImageUrl}`
          : "";

  return buildPromptPayOrderFlexMessage({
    orderNo: params.orderNo,
    totalBaht: params.totalBaht,
    accountType: activeAccount.type,
    bankName: activeAccount.bankName,
    promptpayId: activeAccount.accountNumber,
    promptpayName: activeAccount.accountName,
    qrImageUrl,
    payUrl: `${baseUrl}/orders/${encodedNo}/pay`,
    trackUrl: `${baseUrl}/track?orderNo=${encodedNo}`,
    deliverySlaNote: getDeliverySlaNote(params.deliveryMethod),
    quickReply: params.includeQuickReply ? buildSteakbossQuickReply(baseUrl) : undefined,
  });
}

export async function buildLinePendingPaymentReply(params: {
  userId?: string;
  lineUserId?: string;
}): Promise<{ text: string; flexMessages?: LineMessagePayload[] } | null> {
  if (!params.userId && !params.lineUserId) return null;

  const now = new Date();
  const ownerFilters = [
    ...(params.userId ? [{ userId: params.userId }] : []),
    ...(params.lineUserId ? [{ user: { lineUserId: params.lineUserId } }] : []),
  ];

  const order = await db.order.findFirst({
    where: {
      paymentMethod: "PROMPTPAY",
      status: { in: ["PENDING_APPROVAL", "PENDING_PAYMENT", "SLIP_SUBMITTED"] },
      AND: [
        { OR: ownerFilters },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { orderNo: true, status: true, totalBaht: true, deliveryMethod: true },
  });
  if (!order) return null;

  const baseUrl = resolvePublicHttpsBaseUrl();
  const quickReply = buildSteakbossQuickReply(baseUrl);

  if (order.status === "PENDING_APPROVAL") {
    const text = `ออเดอร์ ${order.orderNo} (ยอด ${formatBaht(order.totalBaht)}) อยู่ระหว่างรอแอดมินยืนยันสต็อกและอนุมัติใบสั่งซื้อครับ\nเมื่อแอดมินอนุมัติแล้ว ระบบจะส่ง QR พร้อมเพย์ให้ทางแชทนี้ทันทีครับ`;
    return { text, flexMessages: [{ type: "text", text, quickReply }] };
  }

  if (order.status === "SLIP_SUBMITTED") {
    const text = `ออเดอร์ ${order.orderNo} (ยอด ${formatBaht(order.totalBaht)}) ได้รับสลิปแล้วครับ\nสถานะ: รอตรวจสอบสลิป (ยังไม่ยืนยันออเดอร์) เมื่อตรวจสลิปผ่านระบบจะยืนยันและตัดสต็อกให้ทันทีครับ`;
    return { text, flexMessages: [{ type: "text", text, quickReply }] };
  }

  const qrFlex = await buildPromptPayFlexForOrder({
    orderNo: order.orderNo,
    totalBaht: order.totalBaht,
    deliveryMethod: order.deliveryMethod,
    includeQuickReply: true,
  });
  const slaNote = getDeliverySlaNote(order.deliveryMethod);
  const text = `ออเดอร์ ${order.orderNo} ยอด ${formatBaht(order.totalBaht)} (สถานะ: รอชำระเงิน — ยังไม่ยืนยันออเดอร์)\nหมายเหตุ: ${slaNote}\nกรุณาสแกน QR พร้อมเพย์ด้านบนแล้วส่งรูปสลิปเข้ามาในแชทนี้เพื่อตรวจสอบและยืนยันออเดอร์ครับ`;
  return { text, flexMessages: [qrFlex] };
}

export async function buildLatestOrderStatusReply(params: {
  userId: string;
  channel: "WEB" | "LINE";
}): Promise<{ text: string; flexMessages?: LineMessagePayload[] } | null> {
  const latest = await db.order.findFirst({
    where: { userId: params.userId },
    orderBy: { createdAt: "desc" },
    select: {
      orderNo: true,
      status: true,
      deliveryMethod: true,
      paymentMethod: true,
      totalBaht: true,
      carrier: true,
      trackingNo: true,
    },
  });
  if (!latest) return null;

  const label = isOrderStatus(latest.status) ? ORDER_STATUS_LABELS[latest.status] : latest.status;
  const trackLine = latest.trackingNo
    ? `\nขนส่ง: ${latest.carrier || "รถเย็น"} เลขพัสดุ ${latest.trackingNo}`
    : "";
  const baseUrl = resolvePublicHttpsBaseUrl();
  const summary = `ออเดอร์ล่าสุดของคุณ ${latest.orderNo}\nสถานะ: ${label}${trackLine}\nยอดรวม ${formatBaht(latest.totalBaht)}\nดูรายละเอียด: ${baseUrl}/track?orderNo=${latest.orderNo}`;

  if (
    params.channel === "LINE" &&
    latest.status === "PENDING_PAYMENT" &&
    latest.paymentMethod === "PROMPTPAY"
  ) {
    const qrFlex = await buildPromptPayFlexForOrder({
      orderNo: latest.orderNo,
      totalBaht: latest.totalBaht,
      deliveryMethod: latest.deliveryMethod,
      includeQuickReply: true,
    });
    return { text: summary, flexMessages: [qrFlex] };
  }
  return { text: summary };
}
