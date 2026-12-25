import { db } from "@/lib/db";
import {
  canCustomerCancelOrder,
  CUSTOMER_CANCELLABLE_STATUSES,
  shouldReleaseStockOnCancel,
  verifyCustomerOrderAccess,
  type OrderStatus,
} from "@/domain/order";
import { voidOrderCommissionInTx } from "./commission.service";
import { notifyOrderStatus, releaseOrderStock } from "./order-lifecycle.service";
import { syncAutoPoOnOrderCancelInTx } from "./purchase-order-approval.service";

export class CustomerCancelError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "CustomerCancelError";
    this.statusCode = statusCode;
  }
}

export interface CustomerCancelResult {
  orderNo: string;
  status: "CANCELLED";
  note: string;
}

export async function cancelOrderByCustomer(
  rawOrderNo: string,
  input: { reason?: string; phoneLast4?: string },
  sessionUserId?: string | null
): Promise<CustomerCancelResult> {
  const orderNo = rawOrderNo.trim().toUpperCase();
  const [existing, sessionUser] = await Promise.all([
    db.order.findUnique({
      where: { orderNo },
      select: {
        id: true,
        orderNo: true,
        status: true,
        userId: true,
        customerPhone: true,
      },
    }),
    sessionUserId
      ? db.user.findUnique({
          where: { id: sessionUserId },
          select: { id: true, phone: true },
        })
      : Promise.resolve(null),
  ]);

  if (!existing) {
    throw new CustomerCancelError("ไม่พบคำสั่งซื้อนี้ในระบบ", 404);
  }

  const authorized = verifyCustomerOrderAccess({
    orderUserId: existing.userId,
    orderPhone: existing.customerPhone,
    sessionUserId: sessionUser?.id ?? null,
    sessionUserPhone: sessionUser?.phone ?? null,
    phoneLast4: input.phoneLast4 ?? null,
  });

  if (!authorized) {
    throw new CustomerCancelError(
      "ไม่สามารถยืนยันสิทธิ์ได้ กรุณากรอกเบอร์โทร 4 ตัวท้ายให้ตรงกับคำสั่งซื้อ",
      403
    );
  }

  if (existing.status === "CANCELLED") {
    throw new CustomerCancelError("คำสั่งซื้อนี้ถูกยกเลิกไปแล้ว", 409);
  }

  if (!canCustomerCancelOrder(existing.status)) {
    throw new CustomerCancelError(
      "ไม่สามารถยกเลิกเองได้เนื่องจากคำสั่งซื้ออยู่ในขั้นตอนตรวจสอบหรือจัดส่งแล้ว กรุณาติดต่อแอดมิน",
      409
    );
  }

  const cleanReason = (input.reason ?? "").trim();
  const note = cleanReason
    ? `ลูกค้ายกเลิกคำสั่งซื้อ: ${cleanReason}`
    : "ลูกค้ายกเลิกคำสั่งซื้อ";
  const previousStatus = existing.status as OrderStatus;

  await db.$transaction(async (tx) => {
    const guarded = await tx.order.updateMany({
      where: {
        id: existing.id,
        status: { in: [...CUSTOMER_CANCELLABLE_STATUSES] },
      },
      data: { status: "CANCELLED" },
    });
    if (guarded.count === 0) {
      throw new CustomerCancelError(
        "สถานะคำสั่งซื้อมีการเปลี่ยนแปลงแล้ว ไม่สามารถยกเลิกได้ กรุณารีเฟรชหน้าจอ",
        409
      );
    }

    await tx.orderEvent.create({
      data: {
        orderId: existing.id,
        status: "CANCELLED",
        note,
        actorId: sessionUser?.id ?? null,
      },
    });
    await syncAutoPoOnOrderCancelInTx(tx, existing.id, existing.orderNo, note);
    await voidOrderCommissionInTx(tx, existing.id, note);
  });

  if (shouldReleaseStockOnCancel(previousStatus)) {
    await releaseOrderStock(
      existing.id,
      existing.orderNo,
      note,
      sessionUser?.id ?? undefined
    );
  }

  await notifyOrderStatus(existing.orderNo, "CANCELLED");

  return { orderNo: existing.orderNo, status: "CANCELLED", note };
}
