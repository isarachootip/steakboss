import { db } from "@/lib/db";
import { multiplyBaht, roundBaht } from "@/domain/money";
import { canSupplierSubmitPrice } from "@/domain/quick-po";
import type { SupplierSubmitPricingInput } from "@/schemas/quick-po.schema";

export interface PortalActor {
  userId: string;
  name: string;
}

export interface SupplierPricingPortalDto {
  poNo: string;
  supplierName: string;
  status: string;
  expectedDate: string;
  note: string;
  isLocked: boolean;
  supplierPricingLockedAt: string | null;
  supplierSubmittedByName: string | null;
  supplierSubmittedAt: string | null;
  supplierShippingBaht: number;
  totalCostBaht: number;
  items: Array<{
    id: string;
    skuSnapshot: string;
    productNameSnapshot: string;
    unitLabel: string;
    itemNote: string;
    orderedQty: number;
    unitCostBaht: number;
    lineTotalBaht: number;
  }>;
}

export async function getSupplierPricingPortalData(
  token: string
): Promise<SupplierPricingPortalDto | null> {
  const po = await db.purchaseOrder.findUnique({
    where: { supplierPricingToken: token },
    include: { items: { orderBy: { id: "asc" } } },
  });
  if (!po) return null;

  return {
    poNo: po.poNo,
    supplierName: po.supplierName,
    status: po.status,
    expectedDate: po.expectedDate.toISOString(),
    note: po.note,
    isLocked: !canSupplierSubmitPrice(po.status, po.supplierPricingLockedAt),
    supplierPricingLockedAt: po.supplierPricingLockedAt?.toISOString() ?? null,
    supplierSubmittedByName: po.supplierSubmittedByName,
    supplierSubmittedAt: po.supplierSubmittedAt?.toISOString() ?? null,
    supplierShippingBaht: po.supplierShippingBaht,
    totalCostBaht: po.totalCostBaht,
    items: po.items.map((item) => ({
      id: item.id,
      skuSnapshot: item.skuSnapshot,
      productNameSnapshot: item.productNameSnapshot,
      unitLabel: item.unitLabel,
      itemNote: item.itemNote,
      orderedQty: item.orderedQty,
      unitCostBaht: item.unitCostBaht,
      lineTotalBaht: item.lineTotalBaht,
    })),
  };
}

export async function submitSupplierPricingByToken(
  token: string,
  input: SupplierSubmitPricingInput,
  actor: PortalActor
): Promise<SupplierPricingPortalDto> {
  await db.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { supplierPricingToken: token },
      include: { items: true },
    });
    if (!po) throw new Error("ไม่พบลิงก์ใบขอราคานี้");
    if (!canSupplierSubmitPrice(po.status, po.supplierPricingLockedAt)) {
      throw new Error("ใบขอราคานี้ได้รับการอนุมัติและล็อกราคาแล้ว ไม่สามารถแก้ไขได้");
    }

    const itemById = new Map(po.items.map((i) => [i.id, i]));
    const updatedCostById = new Map<string, { qty: number; unitCost: number }>();
    for (const item of po.items) {
      updatedCostById.set(item.id, { qty: item.orderedQty, unitCost: item.unitCostBaht });
    }

    for (const row of input.items) {
      const target = itemById.get(row.itemId);
      if (!target) throw new Error("พบรายการสินค้าที่ไม่ได้อยู่ในใบขอราคานี้");
      const qty = row.orderedQty ?? target.orderedQty;
      updatedCostById.set(row.itemId, { qty, unitCost: row.unitCostBaht });
      const lineTotal = roundBaht(multiplyBaht(row.unitCostBaht, qty));
      const nextSellUnit =
        target.sellUnitPriceBaht > 0 ? target.sellUnitPriceBaht : row.unitCostBaht;
      await tx.purchaseOrderItem.update({
        where: { id: target.id },
        data: {
          orderedQty: qty,
          unitCostBaht: row.unitCostBaht,
          lineTotalBaht: lineTotal,
          sellUnitPriceBaht: nextSellUnit,
          sellLineTotalBaht: roundBaht(multiplyBaht(nextSellUnit, qty)),
        },
      });
    }

    let itemsCost = 0;
    for (const v of updatedCostById.values()) {
      itemsCost += roundBaht(multiplyBaht(v.unitCost, v.qty));
    }
    const totalCostBaht = roundBaht(
      Math.max(0, itemsCost + input.supplierShippingBaht - (po.supplierDiscountBaht ?? 0))
    );

    await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: "PRICE_SUBMITTED",
        supplierShippingBaht: input.supplierShippingBaht,
        totalCostBaht,
        supplierSubmittedByUserId: actor.userId,
        supplierSubmittedByName: actor.name,
        supplierSubmittedAt: new Date(),
        ...(input.note !== undefined ? { note: input.note } : {}),
      },
    });
  });

  const refreshed = await getSupplierPricingPortalData(token);
  if (!refreshed) throw new Error("ไม่พบข้อมูลใบขอราคาหลังบันทึก");
  return refreshed;
}
