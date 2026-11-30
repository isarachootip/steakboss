import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { backfillGuestCustomersInTx } from "./customer-backfill.service";

export interface SystemResetSummary {
  orders: number;
  payments: number;
  purchaseOrders: number;
  goodsReceipts: number;
  stockMovements: number;
  chatThreads: number;
  chatMessages: number;
  productsWithStock: number;
  customers: number;
}

export interface SystemResetResult {
  backfilledCustomers: number;
  zeroedProducts: number;
  resetCoupons: number;
  deletedOrders: number;
  deletedPayments: number;
  deletedPurchaseOrders: number;
  deletedGoodsReceipts: number;
  deletedStockMovements: number;
  deletedChatThreads: number;
  deletedChatMessages: number;
  preservedCustomers: number;
}

const CUSTOMER_ROLES = ["CUSTOMER", "WHOLESALE"];

export async function getSystemResetSummary(
  client: PrismaClient = db
): Promise<SystemResetSummary> {
  const [
    orders,
    payments,
    purchaseOrders,
    goodsReceipts,
    stockMovements,
    chatThreads,
    chatMessages,
    productsWithStock,
    customers,
  ] = await Promise.all([
    client.order.count(),
    client.payment.count(),
    client.purchaseOrder.count(),
    client.goodsReceipt.count(),
    client.stockMovement.count(),
    client.chatThread.count(),
    client.chatMessage.count(),
    client.product.count({ where: { stockQty: { not: 0 } } }),
    client.user.count({ where: { role: { in: CUSTOMER_ROLES } } }),
  ]);

  return {
    orders,
    payments,
    purchaseOrders,
    goodsReceipts,
    stockMovements,
    chatThreads,
    chatMessages,
    productsWithStock,
    customers,
  };
}

export async function resetTestTransactionsAndZeroStock(
  options: { includeChats?: boolean } = {},
  client: PrismaClient = db
): Promise<SystemResetResult> {
  const includeChats = options.includeChats ?? true;

  return client.$transaction(async (tx) => {
    const backfilledCustomers = await backfillGuestCustomersInTx(tx);

    // Delete transaction tables in strict FK order
    await tx.goodsReceiptItem.deleteMany({});
    const grn = await tx.goodsReceipt.deleteMany({});
    await tx.purchaseOrderItem.deleteMany({});
    const po = await tx.purchaseOrder.deleteMany({});
    const movements = await tx.stockMovement.deleteMany({});
    const payments = await tx.payment.deleteMany({});
    await tx.orderEvent.deleteMany({});
    await tx.orderItem.deleteMany({});
    const orders = await tx.order.deleteMany({});

    let deletedChatMessages = 0;
    let deletedChatThreads = 0;
    if (includeChats) {
      const msgs = await tx.chatMessage.deleteMany({});
      const threads = await tx.chatThread.deleteMany({});
      deletedChatMessages = msgs.count;
      deletedChatThreads = threads.count;
    }

    const products = await tx.product.updateMany({
      where: { stockQty: { not: 0 } },
      data: { stockQty: 0 },
    });
    const coupons = await tx.coupon.updateMany({
      where: { usedCount: { not: 0 } },
      data: { usedCount: 0 },
    });
    const preservedCustomers = await tx.user.count({
      where: { role: { in: CUSTOMER_ROLES } },
    });

    return {
      backfilledCustomers,
      zeroedProducts: products.count,
      resetCoupons: coupons.count,
      deletedOrders: orders.count,
      deletedPayments: payments.count,
      deletedPurchaseOrders: po.count,
      deletedGoodsReceipts: grn.count,
      deletedStockMovements: movements.count,
      deletedChatThreads,
      deletedChatMessages,
      preservedCustomers,
    };
  });
}
