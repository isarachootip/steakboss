import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { multiplyBaht, roundBaht } from "@/domain/money";
import type { FactoryUpdatePoInput } from "@/schemas/dc-factory.schema";

export async function listFactoryPurchaseOrders(
  factoryId: string,
  client: PrismaClient = db
) {
  return client.purchaseOrder.findMany({
    where: {
      factoryId,
      status: { not: "CANCELLED" },
    },
    include: {
      dc: { select: { id: true, code: true, name: true, phone: true, address: true } },
      items: {
        select: {
          id: true,
          skuSnapshot: true,
          productNameSnapshot: true,
          unitLabel: true,
          orderedQty: true,
          receivedQty: true,
          unitCostBaht: true,
          lineTotalBaht: true,
        },
        orderBy: { id: "asc" },
      },
    },
    orderBy: [{ expectedDate: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
}

export async function updatePurchaseOrderByFactory(
  params: {
    poId: string;
    factoryId: string;
    actorId: string;
    actorName: string;
    input: FactoryUpdatePoInput;
  },
  client: PrismaClient = db
) {
  return client.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: params.poId },
      include: { items: true },
    });
    if (!po) throw new Error("ไม่พบใบสั่งซื้อ (PO) นี้");
    if (po.factoryId !== params.factoryId) {
      throw new Error("ไม่มีสิทธิ์แก้ไขใบสั่งซื้อของโรงงานอื่น");
    }
    if (po.status === "CANCELLED" || po.status === "RECEIVED" || po.status === "SHORT_CLOSED") {
      throw new Error("ใบสั่งซื้อนี้ปิดรายการแล้ว ไม่สามารถแก้ไขได้");
    }

    let nextTotalCost = po.totalCostBaht;
    let priceUpdated = false;

    if (params.input.items && params.input.items.length > 0) {
      if (po.supplierPricingLockedAt) {
        throw new Error("ใบสั่งซื้อนี้ล็อกราคาแล้ว ไม่สามารถแก้ไขราคาต่อหน่วยได้");
      }
      const itemMap = new Map(po.items.map((i) => [i.id, i]));
      const lineTotals = new Map<string, number>(
        po.items.map((i) => [i.id, i.lineTotalBaht])
      );
      for (const row of params.input.items) {
        const target = itemMap.get(row.itemId);
        if (!target) throw new Error("พบรายการสินค้าที่ไม่ได้อยู่ในใบสั่งซื้อนี้");
        const qty = row.orderedQty ?? target.orderedQty;
        const lineTotal = roundBaht(multiplyBaht(row.unitCostBaht, qty));
        lineTotals.set(target.id, lineTotal);
        await tx.purchaseOrderItem.update({
          where: { id: target.id },
          data: {
            orderedQty: qty,
            unitCostBaht: row.unitCostBaht,
            lineTotalBaht: lineTotal,
          },
        });
      }
      const itemsSum = Array.from(lineTotals.values()).reduce((s, v) => s + v, 0);
      const ship = params.input.supplierShippingBaht ?? po.supplierShippingBaht;
      nextTotalCost = roundBaht(Math.max(0, itemsSum + ship - po.supplierDiscountBaht));
      priceUpdated = true;
    }

    const nextStatus =
      priceUpdated && po.status === "WAITING_SUPPLIER_PRICE"
        ? "PRICE_SUBMITTED"
        : po.status;

    return tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: nextStatus,
        ...(params.input.factoryStatus ? { factoryStatus: params.input.factoryStatus } : {}),
        ...(params.input.factoryPromisedDate !== undefined
          ? {
              factoryPromisedDate: params.input.factoryPromisedDate
                ? new Date(params.input.factoryPromisedDate)
                : null,
            }
          : {}),
        ...(params.input.supplierShippingBaht !== undefined
          ? { supplierShippingBaht: params.input.supplierShippingBaht }
          : {}),
        ...(params.input.supplierReceiptNo !== undefined
          ? { supplierReceiptNo: params.input.supplierReceiptNo }
          : {}),
        ...(params.input.note !== undefined ? { note: params.input.note } : {}),
        ...(priceUpdated
          ? {
              totalCostBaht: nextTotalCost,
              supplierSubmittedByUserId: params.actorId,
              supplierSubmittedByName: params.actorName,
              supplierSubmittedAt: new Date(),
            }
          : {}),
      },
      include: {
        dc: { select: { id: true, code: true, name: true } },
        items: true,
      },
    });
  });
}
