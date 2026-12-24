import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  computeRemainingDeductions,
  expandStockDeductions,
  type SkuShortage,
} from "@/domain/inventory";
import { voidOrderCommissionInTx } from "./commission.service";
import { syncAutoPoOnOrderCancelInTx } from "./purchase-order-approval.service";

export { notifyOrderStatus } from "./order-notify.service";

const ORDER_STOCK_INCLUDE = {
  items: {
    include: { product: { include: { bundleComponents: true } } },
  },
} satisfies Prisma.OrderInclude;

type OrderWithStockItems = Prisma.OrderGetPayload<{
  include: typeof ORDER_STOCK_INCLUDE;
}>;

function expandOrderItemDeductions(order: OrderWithStockItems) {
  return expandStockDeductions(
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
}

async function getNetDeductedByProductId(
  tx: Prisma.TransactionClient,
  orderNo: string
): Promise<Map<string, number>> {
  const rows = await tx.stockMovement.findMany({
    where: { orderNo, type: { in: ["DEDUCT", "RELEASE"] } },
    select: { productId: true, deltaQty: true },
  });
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(row.productId, (totals.get(row.productId) ?? 0) - row.deltaQty);
  }
  return totals;
}

export interface DeductOrderStockResult {
  deducted: boolean;
  shortages: string[];
  shortageItems: SkuShortage[];
}

export async function deductOrderStockInTx(
  tx: Prisma.TransactionClient,
  orderId: string,
  orderNo: string,
  actorId?: string | null,
  options?: { requireFull?: boolean; reasonPrefix?: string }
): Promise<DeductOrderStockResult> {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: ORDER_STOCK_INCLUDE,
  });
  if (!order || order.stockDeducted) {
    return { deducted: false, shortages: [], shortageItems: [] };
  }

  const required = expandOrderItemDeductions(order);
  const netDeducted = await getNetDeductedByProductId(tx, orderNo);
  const remaining = computeRemainingDeductions(required, netDeducted);

  if (remaining.length === 0) {
    await tx.order.update({ where: { id: order.id }, data: { stockDeducted: true } });
    return { deducted: false, shortages: [], shortageItems: [] };
  }

  const products = await tx.product.findMany({
    where: { id: { in: remaining.map((r) => r.productId) } },
    select: { id: true, name: true, sku: true, stockQty: true },
  });
  const prodMap = new Map(products.map((p) => [p.id, p]));

  if (options?.requireFull) {
    const missing: string[] = [];
    for (const rem of remaining) {
      const prod = prodMap.get(rem.productId);
      const avail = Math.max(0, prod?.stockQty ?? 0);
      if (avail < rem.remainingQty) {
        missing.push(
          `${prod?.sku ?? rem.productId} (${prod?.name ?? "สินค้า"}) ต้องการเพิ่ม ${rem.remainingQty} แต่คงเหลือ ${avail}`
        );
      }
    }
    if (missing.length > 0) {
      throw new Error(
        `สต็อกยังไม่เพียงพอสำหรับเริ่มแพ็คสินค้า กรุณารับสินค้าเข้าคลัง (GRN) ก่อน: ${missing.join(", ")}`
      );
    }
  }

  const shortages: string[] = [];
  const shortageItems: SkuShortage[] = [];
  let deductedAny = false;
  const reasonText = `${options?.reasonPrefix ?? "ตัดสต็อกยืนยันชำระเงิน"} ${orderNo}`;

  for (const rem of remaining) {
    const prod = prodMap.get(rem.productId);
    if (!prod) continue;

    const availableQty = Math.max(0, prod.stockQty);
    const actualDeduct = Math.min(availableQty, rem.remainingQty);
    if (actualDeduct < rem.remainingQty) {
      shortages.push(`${prod.sku} (${prod.name}) ค้างตัด ${rem.remainingQty} แต่มี ${availableQty}`);
      shortageItems.push({
        productId: prod.id,
        neededQty: rem.remainingQty,
        availableQty,
        shortageQty: rem.remainingQty - actualDeduct,
      });
    }
    if (actualDeduct > 0) {
      deductedAny = true;
      await tx.product.update({ where: { id: prod.id }, data: { stockQty: { decrement: actualDeduct } } });
      if (order.dcId) {
        const dcRow = await tx.dcProductStock.findUnique({
          where: { dcId_productId: { dcId: order.dcId, productId: prod.id } },
          select: { id: true, stockQty: true },
        });
        if (dcRow) {
          await tx.dcProductStock.update({
            where: { id: dcRow.id },
            data: { stockQty: Math.max(0, dcRow.stockQty - actualDeduct) },
          });
        }
      }
      await tx.stockMovement.create({
        data: { productId: prod.id, dcId: order.dcId ?? null, deltaQty: -actualDeduct, type: "DEDUCT", reason: reasonText, orderNo, actorId: actorId ?? null },
      });
    }
  }

  if (shortages.length === 0) {
    await tx.order.update({ where: { id: order.id }, data: { stockDeducted: true } });
  }
  return { deducted: deductedAny, shortages, shortageItems };
}

export async function releaseOrderStock(
  orderId: string,
  orderNo: string,
  reason: string,
  actorId?: string
): Promise<void> {
  await db.$transaction(async (tx) => {
    const netDeducted = await getNetDeductedByProductId(tx, orderNo);
    const toRelease = Array.from(netDeducted.entries()).filter(([, qty]) => qty > 0);
    if (toRelease.length === 0) return;

    for (const [productId, qty] of toRelease) {
      await tx.product.update({ where: { id: productId }, data: { stockQty: { increment: qty } } });
      await tx.stockMovement.create({
        data: { productId, deltaQty: qty, type: "RELEASE", reason, orderNo, actorId: actorId ?? null },
      });
    }
    await tx.order.update({ where: { id: orderId }, data: { stockDeducted: false } });
  });
}

export async function cancelExpiredUnpaidOrders(): Promise<number> {
  const expired = await db.order.findMany({
    where: { status: "PENDING_PAYMENT", expiresAt: { lt: new Date() } },
  });

  for (const order of expired) {
    await db.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "CANCELLED",
          events: {
            create: {
              status: "CANCELLED",
              note: "ยกเลิกอัตโนมัติเนื่องจากเกินกำหนดชำระเงิน",
            },
          },
        },
      });
      await syncAutoPoOnOrderCancelInTx(tx, order.id, order.orderNo, "เกินกำหนดชำระเงิน");
      await voidOrderCommissionInTx(tx, order.id, "เกินกำหนดชำระเงิน");
    });
    await releaseOrderStock(order.id, order.orderNo, "คืนสต็อกอัตโนมัติ (เกินกำหนดโอน)");
  }
  return expired.length;
}
