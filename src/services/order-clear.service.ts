import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { backfillGuestCustomersInTx } from "./customer-backfill.service";

export interface ClearOrdersSummary {
  orders: number;
  payments: number;
  orderItems: number;
  orderEvents: number;
  linkedPurchaseOrders: number;
  preservedPurchaseOrders: number;
  preservedCustomers: number;
}

export interface ClearOrdersResult {
  backfilledCustomers: number;
  detachedPurchaseOrders: number;
  deletedOrders: number;
  deletedPayments: number;
  deletedOrderItems: number;
  deletedOrderEvents: number;
  resetCoupons: number;
  preservedCustomers: number;
}

const CUSTOMER_ROLES = ["CUSTOMER", "WHOLESALE"];

export async function getClearOrdersSummary(
  client: PrismaClient = db
): Promise<ClearOrdersSummary> {
  const [
    orders,
    payments,
    orderItems,
    orderEvents,
    linkedPurchaseOrders,
    preservedPurchaseOrders,
    preservedCustomers,
  ] = await Promise.all([
    client.order.count(),
    client.payment.count(),
    client.orderItem.count(),
    client.orderEvent.count(),
    client.purchaseOrder.count({ where: { sourceOrderId: { not: null } } }),
    client.purchaseOrder.count(),
    client.user.count({ where: { role: { in: CUSTOMER_ROLES } } }),
  ]);

  return {
    orders,
    payments,
    orderItems,
    orderEvents,
    linkedPurchaseOrders,
    preservedPurchaseOrders,
    preservedCustomers,
  };
}

export async function clearAllOrders(
  client: PrismaClient = db
): Promise<ClearOrdersResult> {
  return client.$transaction(async (tx) => {
    const backfilledCustomers = await backfillGuestCustomersInTx(tx);

    const detachedPo = await tx.purchaseOrder.updateMany({
      where: { sourceOrderId: { not: null } },
      data: { sourceOrderId: null },
    });

    const payments = await tx.payment.deleteMany({});
    const orderEvents = await tx.orderEvent.deleteMany({});
    const orderItems = await tx.orderItem.deleteMany({});
    const orders = await tx.order.deleteMany({});

    const coupons = await tx.coupon.updateMany({
      where: { usedCount: { not: 0 } },
      data: { usedCount: 0 },
    });

    const preservedCustomers = await tx.user.count({
      where: { role: { in: CUSTOMER_ROLES } },
    });

    return {
      backfilledCustomers,
      detachedPurchaseOrders: detachedPo.count,
      deletedOrders: orders.count,
      deletedPayments: payments.count,
      deletedOrderItems: orderItems.count,
      deletedOrderEvents: orderEvents.count,
      resetCoupons: coupons.count,
      preservedCustomers,
    };
  });
}
