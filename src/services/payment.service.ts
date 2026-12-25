import { db } from "@/lib/db";
import { formatThaiSlipDateTime } from "@/domain/slip-datetime";
import { normalizeSlipVerifyMode } from "@/domain/slip-verifier";
import {
  getActivePaymentAccount,
  getSlipVerificationReceivers,
} from "./payment-account.service";
import { getStoreSettings } from "./settings.service";
import { computeSlipHash, verifySlipWithAdapter } from "./adapters/slip.adapter";
import { notifyOrderStatus } from "./order-lifecycle.service";
import { buildPaidShortageEventSuffix, finalizePaidOrderInTx } from "./payment-paid.service";
import type { z } from "zod";
import type { submitSlipSchema } from "@/schemas/order.schema";

export { getOrderPaymentDetail } from "./payment-detail.service";
export { reviewOrderSlip } from "./payment-review.service";

export interface SubmitOrderSlipOptions {
  submittedByAdminId?: string;
}

export async function assertSlipNotDuplicate(
  slipBase64: string,
  transRef?: string
): Promise<string> {
  const slipHash = computeSlipHash(slipBase64);
  const dupHash = await db.payment.findUnique({ where: { slipHash } });
  if (dupHash) {
    throw new Error("สลิปนี้ถูกใช้งานในระบบไปแล้ว ไม่สามารถส่งซ้ำได้");
  }
  if (transRef?.trim()) {
    const dupRef = await db.payment.findUnique({
      where: { slipTransRef: transRef.trim() },
    });
    if (dupRef) throw new Error("เลขอ้างอิงสลิปนี้ถูกใช้งานในระบบไปแล้ว");
  }
  return slipHash;
}

export async function submitOrderSlip(
  orderNo: string,
  input: z.infer<typeof submitSlipSchema>,
  options?: SubmitOrderSlipOptions
) {
  const isAdminSubmit = Boolean(options?.submittedByAdminId);
  const order = await db.order.findUnique({ where: { orderNo } });
  if (!order) throw new Error("ไม่พบคำสั่งซื้อนี้");
  const [activeAccount, receivers, settings] = await Promise.all([
    getActivePaymentAccount(db, order.dcId),
    getSlipVerificationReceivers(db, order.dcId),
    getStoreSettings(),
  ]);
  if (order.paymentMethod !== "PROMPTPAY") {
    throw new Error("คำสั่งซื้อนี้เป็นแบบเก็บเงินปลายทาง ไม่ต้องแนบสลิป");
  }
  if (order.status === "PENDING_APPROVAL") {
    throw new Error("คำสั่งซื้อนี้อยู่ระหว่างรอแอดมินตรวจสอบสต็อกและอนุมัติใบสั่งซื้อ ยังไม่สามารถแนบสลิปได้");
  }
  if (!["PENDING_PAYMENT", "SLIP_SUBMITTED"].includes(order.status)) {
    throw new Error("คำสั่งซื้อนี้ไม่อยู่ในสถานะรอชำระเงิน");
  }

  await assertSlipNotDuplicate(input.slipBase64, input.transRef);

  const result = await verifySlipWithAdapter({
    slipBase64: input.slipBase64,
    expectedAmountBaht: order.totalBaht,
    expectedPromptPayId: activeAccount.accountNumber,
    expectedPromptPayName: activeAccount.accountName,
    expectedReceivers: receivers,
    orderCreatedAt: order.createdAt,
    allowPreOrderTransfer: isAdminSubmit,
    slipVerifyMode: normalizeSlipVerifyMode(settings?.slipVerifyMode),
    transRef: input.transRef,
    usageCtx: {
      channel: isAdminSubmit ? "ADMIN" : order.channel === "LINE" ? "LINE" : "WEB",
      userId: order.userId,
      customerName: order.customerName,
      referenceLabel: order.orderNo,
    },
  });

  if (result.transRef) {
    const dupRef = await db.payment.findUnique({ where: { slipTransRef: result.transRef } });
    if (dupRef) throw new Error("เลขอ้างอิงสลิปนี้ถูกใช้งานในระบบไปแล้ว");
  }

  const paymentStatus =
    result.status === "VERIFIED"
      ? "VERIFIED"
      : result.status === "REJECTED" && !isAdminSubmit
        ? "REJECTED"
        : "PENDING";
  const nextOrderStatus =
    paymentStatus === "VERIFIED"
      ? "PAID"
      : paymentStatus === "REJECTED"
        ? "PENDING_PAYMENT"
        : "SLIP_SUBMITTED";
  const keepUniqueIdentifiers = result.status !== "REJECTED";
  const transferSuffix = result.transferAt ? ` · โอนเมื่อ ${formatThaiSlipDateTime(result.transferAt)}` : "";

  const { payment, autoPo } = await db.$transaction(async (tx) => {
    const p = await tx.payment.create({
      data: {
        orderId: order.id,
        method: "PROMPTPAY",
        status: paymentStatus,
        amountBaht: order.totalBaht,
        slipUrl: input.slipBase64,
        slipHash: keepUniqueIdentifiers ? result.slipHash : null,
        slipTransRef: keepUniqueIdentifiers ? result.transRef : null,
        provider: result.provider,
        rejectReason: result.reason ?? null,
        verifiedById: paymentStatus === "VERIFIED" ? (options?.submittedByAdminId ?? null) : null,
        verifiedAt: paymentStatus === "VERIFIED" ? new Date() : null,
      },
    });

    let shortageNote = "";
    let createdAutoPo: { id: string; poNo: string } | null = null;
    if (paymentStatus === "VERIFIED") {
      const paidRes = await finalizePaidOrderInTx(tx, {
        orderId: order.id,
        orderNo: order.orderNo,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        actorId: options?.submittedByAdminId ?? null,
      });
      createdAutoPo = paidRes.autoPo;
      shortageNote = buildPaidShortageEventSuffix(paidRes);
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: nextOrderStatus,
        events: {
          create: {
            status: nextOrderStatus,
            note:
              paymentStatus === "VERIFIED"
                ? `ตรวจสลิปอัตโนมัติผ่าน (${result.provider}${transferSuffix}) และตัดสต็อกแล้ว${shortageNote}`
                : paymentStatus === "REJECTED"
                  ? `สลิปไม่ผ่าน: ${result.reason ?? ""}`
                  : result.reason || (isAdminSubmit ? "แอดมินแนบสลิปแล้ว รอกดยืนยันรับยอด" : "ลูกค้าแนบสลิปแล้ว รอแอดมินตรวจสอบ"),
            actorId: options?.submittedByAdminId ?? null,
          },
        },
      },
    });
    return { payment: p, autoPo: createdAutoPo };
  });

  await notifyOrderStatus(
    orderNo,
    nextOrderStatus,
    autoPo ? { poId: autoPo.id, poNo: autoPo.poNo } : undefined
  );
  return { payment, orderStatus: nextOrderStatus, reason: result.reason, autoPurchaseOrder: autoPo };
}
