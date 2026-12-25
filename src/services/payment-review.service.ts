import { db } from "@/lib/db";
import { computeSlipHash } from "./adapters/slip.adapter";
import { notifyOrderStatus } from "./order-lifecycle.service";
import { buildPaidShortageEventSuffix, finalizePaidOrderInTx } from "./payment-paid.service";
import type { z } from "zod";
import type { reviewSlipSchema } from "@/schemas/order.schema";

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

  let resolvedSlipHash = targetPayment.slipHash;
  if (input.decision === "APPROVE" && !resolvedSlipHash && targetPayment.slipUrl) {
    const computed = computeSlipHash(targetPayment.slipUrl);
    const dupHash = await db.payment.findFirst({
      where: { slipHash: computed, id: { not: targetPayment.id } },
      select: { id: true },
    });
    if (dupHash) {
      throw new Error("สลิปนี้ถูกใช้งานในออเดอร์อื่นไปแล้ว ไม่สามารถอนุมัติซ้ำได้");
    }
    resolvedSlipHash = computed;
  }

  const nextStatus = input.decision === "APPROVE" ? "PAID" : "PENDING_PAYMENT";
  const autoPo = await db.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: input.paymentId },
      data: {
        status: input.decision === "APPROVE" ? "VERIFIED" : "REJECTED",
        verifiedById: adminId,
        verifiedAt: new Date(),
        ...(input.decision === "APPROVE" && resolvedSlipHash ? { slipHash: resolvedSlipHash } : {}),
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
