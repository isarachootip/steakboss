import QRCode from "qrcode";
import { db } from "@/lib/db";
import { buildPromptPayPayload } from "@/domain/promptpay";
import { getStoreSettings } from "./settings.service";
import { getActivePaymentAccount } from "./payment-account.service";

export async function getOrderPaymentDetail(orderNo: string) {
  const [order, settings] = await Promise.all([
    db.order.findUnique({
      where: { orderNo },
      include: {
        items: true,
        payments: { orderBy: { createdAt: "desc" } },
        user: { select: { lineUserId: true } },
        dc: { select: { id: true, code: true, name: true } },
      },
    }),
    getStoreSettings(),
  ]);
  if (!order) return null;
  const paymentAccount = await getActivePaymentAccount(db, order.dcId);

  let qrDataUrl: string | null = null;
  const allowQr = order.status !== "PENDING_APPROVAL" && order.status !== "CANCELLED";
  if (order.paymentMethod === "PROMPTPAY" && allowQr) {
    if (paymentAccount.type === "PROMPTPAY" && paymentAccount.accountNumber) {
      const payload = buildPromptPayPayload(paymentAccount.accountNumber, order.totalBaht);
      qrDataUrl = await QRCode.toDataURL(payload, { width: 280, margin: 1 });
    } else if (paymentAccount.type === "BANK" && paymentAccount.qrImageUrl) {
      qrDataUrl = paymentAccount.qrImageUrl;
    }
  }

  return {
    order,
    promptpayId: paymentAccount.accountNumber,
    promptpayName: paymentAccount.accountName,
    paymentAccount,
    qrDataUrl,
    hasLineLinked: Boolean(order.user?.lineUserId),
    lineOaUrl: settings.lineOaUrl,
  };
}
