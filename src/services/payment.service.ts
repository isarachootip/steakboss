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
import type { reviewSlipSchema, submitSlipSchema } from "@/schemas/order.schema";

export { getOrderPaymentDetail } from "./payment-detail.service";

export async function submitOrderSlip(
  orderNo: string,
  input: z.infer<typeof submitSlipSchema>
) {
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

  const slipHash = computeSlipHash(input.slipBase64);
  const dupHash = await db.payment.findUnique({ where: { slipHash } });
  if (dupHash) {
    throw new Error("สลิปนี้ถูกใช้งานในระบบไปแล้ว ไม่สามารถส่งซ้ำได้");
  }

  if (input.transRef?.trim()) {
    const dupRef = await db.payment.findUnique({ where: { slipTransRef: input.transRef.trim() } });
    if (dupRef) throw new Error("เลขอ้างอิงสลิปนี้ถูกใช้งานในระบบไปแล้ว");
  }

  const result = await verifySlipWithAdapter({
    slipBase64: input.slipBase64,
    expectedAmountBaht: order.totalBaht,
    expectedPromptPayId: activeAccount.accountNumber,
    expectedPromptPayName: activeAccount.accountName,
    expectedReceivers: receivers,
    orderCreatedAt: order.createdAt,
    slipVerifyMode: normalizeSlipVerifyMode(settings?.slipVerifyMode),
    transRef: input.transRef,
    usageCtx: { channel: order.channel === "LINE" ? "LINE" : "WEB", userId: order.userId, customerName: order.customerName, referenceLabel: order.orderNo },
  });

  if (result.transRef) {
    const dupRef = await db.payment.findUnique({ where: { slipTransRef: result.transRef } });
    if (dupRef) throw new Error("เลขอ้างอิงสลิปนี้ถูกใช้งานในระบบไปแล้ว");
  }

  const paymentStatus =
    result.status === "VERIFIED" ? "VERIFIED" : result.status === "REJECTED" ? "REJECTED" : "PENDING";
  const nextOrderStatus =
    result.status === "VERIFIED" ? "PAID" : result.status === "REJECTED" ? "PENDING_PAYMENT" : "SLIP_SUBMITTED";
  const transferSuffix = result.transferAt ? ` · โอนเมื่อ ${formatThaiSlipDateTime(result.transferAt)}` : "";

  const { payment, autoPo } = await db.$transaction(async (tx) => {
    const p = await tx.payment.create({
      data: {
        orderId: order.id,
        method: "PROMPTPAY",
        status: paymentStatus,
        amountBaht: order.totalBaht,
        slipUrl: input.slipBase64,
        slipHash: paymentStatus === "REJECTED" ? null : result.slipHash,
        slipTransRef: paymentStatus === "REJECTED" ? null : result.transRef,
        provider: result.provider,
        rejectReason: result.reason ?? null,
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
        actorId: null,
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
                  : result.reason || "ลูกค้าแนบสลิปแล้ว รอแอดมินตรวจสอบ",
          },
        },
      },
    });
    return { payment: p, autoPo: createdAutoPo };
  });

  await notifyOrderStatus(orderNo, nextOrderStatus, autoPo ? { poId: autoPo.id, poNo: autoPo.poNo } : undefined);
  return { payment, orderStatus: nextOrderStatus, reason: result.reason, autoPurchaseOrder: autoPo };
}

export async function reviewOrderSlip(
  orderNo: string,
  input: z.infer<typeof reviewSlipSchema>,
  adminId: string
) {
  const order = await db.order.findUnique({
    where: { orderNo },
    include: { payments: { where: { id: input.paymentId }, take: 1 } },
  });
  if (!order) throw new Error("ไม่พบคำสั่งซื้อนี้");
  const targetPayment = order.payments[0];
  if (!targetPayment) throw new Error("ไม่พบรายการสลิปของคำสั่งซื้อนี้");
  if (input.decision === "APPROVE" && !targetPayment.slipUrl?.trim()) {
    throw new Error("ไม่พบรูปสลิปสำหรับตรวจสอบ ไม่สามารถอนุมัติการชำระเงินได้");
  }

  const nextStatus = input.decision === "APPROVE" ? "PAID" : "PENDING_PAYMENT";
  const autoPo = await db.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: input.paymentId },
      data: {
        status: input.decision === "APPROVE" ? "VERIFIED" : "REJECTED",
        verifiedById: adminId,
        verifiedAt: new Date(),
        rejectReason: input.decision === "REJECT" ? input.rejectReason || "สลิปไม่ถูกต้อง" : null,
      },
    });

    let shortageNote = "";
    let createdAutoPo: { id: string; poNo: string } | null = null;
    if (input.decision === "APPROVE") {
      await tx.payment.updateMany({
        where: { orderId: order.id, status: "PENDING", id: { not: input.paymentId } },
        data: { status: "REJECTED", rejectReason: "อนุมัติสลิปใบอื่นแทนแล้ว" },
      });
      const paidRes = await finalizePaidOrderInTx(tx, {
        orderId: order.id,
        orderNo: order.orderNo,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        actorId: adminId,
      });
      createdAutoPo = paidRes.autoPo;
      shortageNote = buildPaidShortageEventSuffix(paidRes);
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: nextStatus,
        events: {
          create: {
            status: nextStatus,
            note:
              input.decision === "APPROVE"
                ? `แอดมินตรวจสอบสลิปและยืนยันรับยอด + ตัดสต็อกแล้ว${shortageNote}`
                : `ปฏิเสธสลิป: ${input.rejectReason || "กรุณาแนบสลิปใหม่"}`,
            actorId: adminId,
          },
        },
      },
    });
    return createdAutoPo;
  });

  await notifyOrderStatus(
    orderNo,
    nextStatus,
    autoPo ? { poId: autoPo.id, poNo: autoPo.poNo } : undefined
  );
  return { orderStatus: nextStatus, autoPurchaseOrder: autoPo };
}
