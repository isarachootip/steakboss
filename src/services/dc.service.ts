import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import type {
  AdjustDcStockInput,
  CreateDcInput,
  UpdateDcInput,
} from "@/schemas/dc-factory.schema";

type DbOrTx = PrismaClient | Prisma.TransactionClient;

export async function listDistributionCenters(client: PrismaClient = db) {
  return client.distributionCenter.findMany({
    include: {
      _count: {
        select: {
          staff: true,
          salesAgents: true,
          orders: true,
          paymentAccounts: true,
        },
      },
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

export async function createDistributionCenter(
  input: CreateDcInput,
  client: PrismaClient = db
) {
  return client.$transaction(async (tx) => {
    const dup = await tx.distributionCenter.findUnique({
      where: { code: input.code },
      select: { id: true },
    });
    if (dup) throw new Error(`รหัสศูนย์กระจายสินค้า ${input.code} มีอยู่แล้ว`);

    if (input.isDefault) {
      await tx.distributionCenter.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    const dc = await tx.distributionCenter.create({ data: input });

    // Initialize zero-stock rows for all existing active products so the DC can receive stock immediately
    const products = await tx.product.findMany({
      select: { id: true, lowStockThreshold: true },
    });
    if (products.length > 0) {
      await tx.dcProductStock.createMany({
        data: products.map((p) => ({
          dcId: dc.id,
          productId: p.id,
          stockQty: 0,
          lowStockThreshold: p.lowStockThreshold,
        })),
        skipDuplicates: true,
      });
    }
    return dc;
  });
}

export async function updateDistributionCenter(
  id: string,
  input: UpdateDcInput,
  client: PrismaClient = db
) {
  const existing = await client.distributionCenter.findUnique({ where: { id } });
  if (!existing) throw new Error("ไม่พบศูนย์กระจายสินค้า (DC)");

  return client.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.distributionCenter.updateMany({
        where: { isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }
    return tx.distributionCenter.update({ where: { id }, data: input });
  });
}

/**
 * Adjusts stock inside DcProductStock for a specific DC and keeps Product.stockQty synchronized
 * with the sum across active DCs (so storefront availability stays consistent).
 */
export async function applyDcStockDeltaInTx(
  tx: DbOrTx,
  params: {
    dcId: string;
    productId: string;
    deltaQty: number;
    type: "RESTOCK" | "DEDUCT" | "RELEASE" | "ADJUST";
    reason: string;
    orderNo?: string | null;
    purchaseOrderNo?: string | null;
    goodsReceiptNo?: string | null;
    actorId?: string | null;
    skipProductSync?: boolean;
  }
): Promise<{ stockQty: number }> {
  const existing = await tx.dcProductStock.findUnique({
    where: { dcId_productId: { dcId: params.dcId, productId: params.productId } },
    select: { id: true, stockQty: true },
  });

  const nextQty = Math.max(0, (existing?.stockQty ?? 0) + params.deltaQty);
  if (existing) {
    await tx.dcProductStock.update({
      where: { id: existing.id },
      data: { stockQty: nextQty },
    });
  } else {
    await tx.dcProductStock.create({
      data: {
        dcId: params.dcId,
        productId: params.productId,
        stockQty: nextQty,
      },
    });
  }

  if (!params.skipProductSync) {
    const agg = await tx.dcProductStock.aggregate({
      where: { productId: params.productId },
      _sum: { stockQty: true },
    });
    await tx.product.update({
      where: { id: params.productId },
      data: { stockQty: Math.max(0, agg._sum.stockQty ?? nextQty) },
    });
  }

  await tx.stockMovement.create({
    data: {
      productId: params.productId,
      dcId: params.dcId,
      deltaQty: params.deltaQty,
      type: params.type,
      reason: params.reason,
      orderNo: params.orderNo ?? null,
      purchaseOrderNo: params.purchaseOrderNo ?? null,
      goodsReceiptNo: params.goodsReceiptNo ?? null,
      actorId: params.actorId ?? null,
    },
  });

  return { stockQty: nextQty };
}

export async function adjustDcStockManual(
  dcId: string,
  input: AdjustDcStockInput,
  actorId: string,
  client: PrismaClient = db
) {
  return client.$transaction((tx) =>
    applyDcStockDeltaInTx(tx, {
      dcId,
      productId: input.productId,
      deltaQty: input.deltaQty,
      type: "ADJUST",
      reason: input.reason,
      actorId,
    })
  );
}

export async function listDcProductStocks(dcId: string, client: PrismaClient = db) {
  return client.dcProductStock.findMany({
    where: { dcId },
    include: {
      product: { select: { id: true, sku: true, name: true, priceBaht: true, isActive: true } },
    },
    orderBy: [{ stockQty: "asc" }, { product: { name: "asc" } }],
  });
}
