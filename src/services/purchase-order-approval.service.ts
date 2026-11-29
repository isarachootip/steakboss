import { db } from "@/lib/db";
import { getStoreSettings } from "./settings.service";
import { notifyOrderStatus } from "./order-notify.service";
import {
  mapPurchaseOrderDetail,
  PO_DETAIL_INCLUDE,
  type PurchaseOrderDetailDto,
} from "./purchase-order-mapper";

export {
  createAutoPurchaseOrderInTx,
  syncAutoPoOnOrderCancelInTx,
} from "./purchase-order-auto.service";

export async function approvePurchaseOrder(
  id: string,
  actorId: string
): Promise<PurchaseOrderDetailDto> {
  const settings = await getStoreSettings();
  let approvedOrderNo: string | null = null;

  const updated = await db.$transaction(async (tx) => {
    const existing = await tx.purchaseOrder.findUnique({
      where: { id },
      include: { sourceOrder: { select: { id: true, orderNo: true, status: true } } },
    });
    if (!existing) throw new Error("ไม่พบใบสั่งซื้อนี้");
    if (existing.status !== "PENDING_APPROVAL") {
      throw new Error("อนุมัติได้เฉพาะใบสั่งซื้อที่อยู่ในสถานะรออนุมัติเท่านั้น");
    }

    const now = new Date();
    if (existing.sourceOrder && existing.sourceOrder.status === "PENDING_APPROVAL") {
      approvedOrderNo = existing.sourceOrder.orderNo;
      const expiresAt = new Date(now.getTime() + settings.unpaidExpireHours * 3600_000);
      await tx.order.update({
        where: { id: existing.sourceOrder.id },
        data: {
          status: "PENDING_PAYMENT",
          expiresAt,
          events: {
            create: {
              status: "PENDING_PAYMENT",
              note: `แอดมินอนุมัติใบสั่งซื้อ ${existing.poNo} แล้ว เปิดให้ลูกค้าชำระเงิน`,
              actorId,
            },
          },
        },
      });
    }

    return tx.purchaseOrder.update({
      where: { id },
      data: { status: "OPEN", approvedById: actorId, approvedAt: now },
      include: PO_DETAIL_INCLUDE,
    });
  });

  if (approvedOrderNo) {
    await notifyOrderStatus(approvedOrderNo, "PENDING_PAYMENT");
  }
  return mapPurchaseOrderDetail(updated, true);
}

export async function rejectPurchaseOrder(
  id: string,
  reason: string,
  actorId: string
): Promise<PurchaseOrderDetailDto> {
  const cleanReason = reason.trim() || "ไม่สามารถจัดหาสินค้าได้ในรอบนี้";
  let cancelledOrderNo: string | null = null;

  const updated = await db.$transaction(async (tx) => {
    const existing = await tx.purchaseOrder.findUnique({
      where: { id },
      include: { sourceOrder: { select: { id: true, orderNo: true, status: true } } },
    });
    if (!existing) throw new Error("ไม่พบใบสั่งซื้อนี้");
    if (existing.status !== "PENDING_APPROVAL") {
      throw new Error("ปฏิเสธได้เฉพาะใบสั่งซื้อที่อยู่ในสถานะรออนุมัติเท่านั้น");
    }

    const now = new Date();
    if (existing.sourceOrder && existing.sourceOrder.status === "PENDING_APPROVAL") {
      cancelledOrderNo = existing.sourceOrder.orderNo;
      await tx.order.update({
        where: { id: existing.sourceOrder.id },
        data: {
          status: "CANCELLED",
          events: {
            create: {
              status: "CANCELLED",
              note: `แอดมินปฏิเสธคำสั่งซื้อ (${existing.poNo}): ${cleanReason}`,
              actorId,
            },
          },
        },
      });
    }

    const appendedNote = [existing.note, `[ปฏิเสธ PO] ${cleanReason}`]
      .filter(Boolean)
      .join("\n");

    return tx.purchaseOrder.update({
      where: { id },
      data: { status: "CANCELLED", closedAt: now, note: appendedNote },
      include: PO_DETAIL_INCLUDE,
    });
  });

  if (cancelledOrderNo) {
    await notifyOrderStatus(cancelledOrderNo, "CANCELLED", { rejectReason: cleanReason });
  }
  return mapPurchaseOrderDetail(updated, true);
}
