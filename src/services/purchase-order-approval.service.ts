import { db } from "@/lib/db";
import { calculateAutoPoOrderPricing } from "@/domain/auto-po-pricing";
import type { ApproveAutoPoPricingInput } from "@/schemas/purchase-order.schema";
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
  actorId: string,
  pricing?: ApproveAutoPoPricingInput
): Promise<PurchaseOrderDetailDto> {
  const settings = await getStoreSettings();
  let approvedOrderNo: string | null = null;

  const updated = await db.$transaction(async (tx) => {
    const existing = await tx.purchaseOrder.findUnique({
      where: { id },
      include: {
        sourceOrder: {
          select: {
            id: true,
            orderNo: true,
            status: true,
            codFeeBaht: true,
            totalBaht: true,
            items: {
              select: { id: true, quantity: true, unitPriceBaht: true },
            },
          },
        },
      },
    });
    if (!existing) throw new Error("ไม่พบใบสั่งซื้อนี้");
    if (existing.status !== "PENDING_APPROVAL") {
      throw new Error("อนุมัติได้เฉพาะใบสั่งซื้อที่อยู่ในสถานะรออนุมัติเท่านั้น");
    }

    const now = new Date();
    if (existing.sourceOrder && existing.sourceOrder.status === "PENDING_APPROVAL") {
      approvedOrderNo = existing.sourceOrder.orderNo;
      const expiresAt = new Date(now.getTime() + settings.unpaidExpireHours * 3600_000);

      let finalizedTotalBaht = existing.sourceOrder.totalBaht;
      let pricingUpdateData:
        | { subtotalBaht: number; shippingBaht: number; discountBaht: number; totalBaht: number }
        | undefined;

      if (pricing) {
        const priceById = new Map(pricing.items.map((i) => [i.orderItemId, i.unitPriceBaht]));
        for (const item of existing.sourceOrder.items) {
          if (!priceById.has(item.id)) {
            throw new Error("ข้อมูลราคาสินค้าลูกค้าไม่ครบทุกรายการ");
          }
        }
        const computed = calculateAutoPoOrderPricing({
          items: existing.sourceOrder.items.map((item) => ({
            orderItemId: item.id,
            quantity: item.quantity,
            unitPriceBaht: priceById.get(item.id) ?? item.unitPriceBaht,
          })),
          shippingBaht: pricing.shippingBaht,
          discountBaht: pricing.discountBaht,
          codFeeBaht: existing.sourceOrder.codFeeBaht,
        });

        for (const line of computed.items) {
          await tx.orderItem.update({
            where: { id: line.orderItemId },
            data: {
              unitPriceBaht: line.unitPriceBaht,
              lineTotalBaht: line.lineTotalBaht,
            },
          });
        }

        finalizedTotalBaht = computed.totalBaht;
        pricingUpdateData = {
          subtotalBaht: computed.subtotalBaht,
          shippingBaht: computed.shippingBaht,
          discountBaht: computed.discountBaht,
          totalBaht: computed.totalBaht,
        };
      }

      await tx.order.update({
        where: { id: existing.sourceOrder.id },
        data: {
          status: "PENDING_PAYMENT",
          expiresAt,
          ...(pricingUpdateData ?? {}),
          events: {
            create: {
              status: "PENDING_PAYMENT",
              note: `แอดมินสรุปราคาจากโรงงาน (${existing.poNo}) ยอดชำระสุทธิ ฿${finalizedTotalBaht.toLocaleString("th-TH")} และเปิดให้ลูกค้าชำระเงินแล้ว`,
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
