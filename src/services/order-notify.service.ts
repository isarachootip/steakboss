import { db } from "@/lib/db";
import { computeRemainingDeductions, expandStockDeductions } from "@/domain/inventory";
import { isOrderStatus, ORDER_STATUS_LABELS, type OrderStatus } from "@/domain/order";
import { getDeliverySlaNote } from "@/domain/shipping";
import {
  buildOrderFlexMessage,
  pushLineMessage,
} from "./adapters/line.adapter";
import {
  buildAutoPoGrnReadyFlexMessage,
  buildAutoPoStaffFlexMessage,
} from "./adapters/line-staff-flex";
import {
  buildPromptPayFlexForOrder,
  resolvePublicHttpsBaseUrl,
} from "./line-payment-reply.service";

export interface NotifyOrderExtra {
  poNo?: string;
  poId?: string;
  rejectReason?: string;
}

export async function notifyOrderStatus(
  orderNo: string,
  status: OrderStatus,
  extra?: NotifyOrderExtra
): Promise<void> {
  const order = await db.order.findUnique({
    where: { orderNo },
    include: { user: { select: { lineUserId: true } } },
  });
  if (!order) return;

  const baseUrl = resolvePublicHttpsBaseUrl();
  const trackUrl = `${baseUrl}/track?orderNo=${encodeURIComponent(order.orderNo)}`;

  let detail = `สถานะปัจจุบัน: ${ORDER_STATUS_LABELS[status]}`;
  if (status === "SHIPPED" && order.trackingNo) {
    detail = `ขนส่ง ${order.carrier || "รถเย็น"} เลขพัสดุ ${order.trackingNo}`;
  } else if (status === "PAID") {
    detail = `ยืนยันการชำระเงินเรียบร้อยแล้ว · ${getDeliverySlaNote(order.deliveryMethod)}`;
  } else if (status === "PENDING_APPROVAL") {
    detail =
      "สินค้าบางรายการต้องรอสั่งผลิตจากโรงงาน แอดมินกำลังสรุปราคา PO และจะแจ้งยอดพร้อมส่ง QR ชำระเงินให้หลังยืนยันครับ";
  } else if (status === "CANCELLED" && extra?.rejectReason?.trim()) {
    detail = `ยกเลิกออเดอร์: ${extra.rejectReason.trim()}`;
  }

  const tasks: Array<Promise<unknown>> = [];

  if (order.user?.lineUserId) {
    const lineUserId = order.user.lineUserId;
    tasks.push(
      (async () => {
        if (status === "PENDING_PAYMENT" && order.paymentMethod === "PROMPTPAY") {
          const qrFlex = await buildPromptPayFlexForOrder({
            orderNo: order.orderNo,
            totalBaht: order.totalBaht,
            deliveryMethod: order.deliveryMethod,
            includeQuickReply: true,
          });
          await pushLineMessage(lineUserId, [qrFlex]);
        } else {
          await pushLineMessage(lineUserId, [
            buildOrderFlexMessage({
              orderNo: order.orderNo,
              statusLabel: ORDER_STATUS_LABELS[status],
              totalBaht: order.totalBaht,
              hidePrice: status === "PENDING_APPROVAL",
              detailLine: detail,
              trackUrl,
              confirmDeliveredOrderNo: status === "SHIPPED" ? order.orderNo : undefined,
            }),
          ]);
        }
      })()
    );
  }

  const staffGroupId = process.env.LINE_STAFF_GROUP_ID?.trim();
  if (staffGroupId) {
    const shouldPushAutoPoCard =
      status === "PENDING_APPROVAL" || (status === "PAID" && Boolean(extra?.poId));
    if (shouldPushAutoPoCard) {
      const mode = status === "PAID" ? "OPEN_AFTER_PAID" : "PENDING_APPROVAL";
      tasks.push(
        (async () => {
          const po = extra?.poId
            ? await db.purchaseOrder.findUnique({ where: { id: extra.poId }, include: { items: { orderBy: { skuSnapshot: "asc" } } } })
            : null;
          await pushLineMessage(staffGroupId, [
            buildAutoPoStaffFlexMessage({
              poNo: po?.poNo ?? extra?.poNo ?? "AUTO-PO",
              orderNo: order.orderNo,
              customerName: order.customerName,
              customerPhone: order.customerPhone,
              totalBaht: order.totalBaht,
              items: (po?.items ?? []).map((it) => ({ sku: it.skuSnapshot, name: it.productNameSnapshot, qty: it.orderedQty })),
              approveUrl: extra?.poId ? `${baseUrl}/admin/purchase-orders/${extra.poId}` : `${baseUrl}/admin/purchase-orders`,
              ordersUrl: `${baseUrl}/admin/orders?q=${encodeURIComponent(order.orderNo)}`,
              mode,
            }),
          ]);
        })()
      );
    } else if (["PENDING_PAYMENT", "CONFIRMED", "SLIP_SUBMITTED", "PAID"].includes(status)) {
      tasks.push(
        pushLineMessage(staffGroupId, [
          { type: "text", text: `[Steakboss] ออเดอร์ ${order.orderNo} (${ORDER_STATUS_LABELS[status]}) ยอด ฿${order.totalBaht.toLocaleString("th-TH")} — คุณ${order.customerName}` },
        ])
      );
    }
  }

  if (tasks.length > 0) await Promise.all(tasks);
}

export async function notifyStaffIfAutoPoOrderReady(params: {
  purchaseOrderId: string;
  poNo: string;
  receiptNo: string;
}): Promise<boolean> {
  const staffGroupId = process.env.LINE_STAFF_GROUP_ID?.trim();
  if (!staffGroupId) return false;

  const po = await db.purchaseOrder.findUnique({
    where: { id: params.purchaseOrderId },
    include: {
      sourceOrder: {
        include: {
          items: { include: { product: { include: { bundleComponents: true } } } },
        },
      },
    },
  });
  const order = po?.sourceOrder;
  if (!order || ["CANCELLED", "PACKING", "SHIPPED", "DELIVERED"].includes(order.status)) {
    return false;
  }

  const required = expandStockDeductions(
    order.items.map((item) => ({
      quantity: item.quantity,
      product: {
        id: item.productId,
        isBundle: item.product.isBundle,
        isActive: true,
        stockQty: item.product.stockQty,
        components: item.product.bundleComponents.map((b) => ({
          childProductId: b.childProductId,
          quantity: b.quantity,
          childStockQty: 0,
          childPriceBaht: 0,
        })),
      },
    }))
  );
  const moves = await db.stockMovement.findMany({
    where: { orderNo: order.orderNo, type: { in: ["DEDUCT", "RELEASE"] } },
    select: { productId: true, deltaQty: true },
  });
  const netDeducted = new Map<string, number>();
  for (const m of moves) {
    netDeducted.set(m.productId, (netDeducted.get(m.productId) ?? 0) - m.deltaQty);
  }
  const remaining = computeRemainingDeductions(required, netDeducted);
  if (remaining.length > 0) {
    const prods = await db.product.findMany({
      where: { id: { in: remaining.map((r) => r.productId) } },
      select: { id: true, stockQty: true },
    });
    const stockMap = new Map(prods.map((p) => [p.id, Math.max(0, p.stockQty)]));
    const allReady = remaining.every((r) => (stockMap.get(r.productId) ?? 0) >= r.remainingQty);
    if (!allReady) return false;
  }

  const baseUrl = resolvePublicHttpsBaseUrl();
  const statusLabel = isOrderStatus(order.status) ? ORDER_STATUS_LABELS[order.status] : order.status;
  const flex = buildAutoPoGrnReadyFlexMessage({
    receiptNo: params.receiptNo,
    poNo: params.poNo,
    orderNo: order.orderNo,
    customerName: order.customerName,
    orderStatusLabel: statusLabel,
    isPaid: order.status === "PAID" || order.status === "CONFIRMED",
    ordersUrl: `${baseUrl}/admin/orders?q=${encodeURIComponent(order.orderNo)}`,
  });
  await pushLineMessage(staffGroupId, [flex]);
  return true;
}
