import { db } from "@/lib/db";
import {
  enrichProduct,
  PRODUCT_INCLUDE,
  type EnrichedProduct,
} from "./product-mapper";
import type { z } from "zod";
import type {
  createProductSchema,
  updateProductSchema,
} from "@/schemas/product.schema";

export type { EnrichedProduct } from "./product-mapper";

function isSellableCatalogRow(row: {
  isActive: boolean;
  isBundle: boolean;
  bundleComponents: Array<{ child: { isActive: boolean } }>;
}): boolean {
  if (!row.isActive) return false;
  if (row.isBundle && row.bundleComponents.some((b) => !b.child.isActive)) {
    return false;
  }
  return true;
}

export async function listCatalogProducts(): Promise<EnrichedProduct[]> {
  const rows = await db.product.findMany({
    where: { isActive: true },
    include: PRODUCT_INCLUDE,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return rows.filter(isSellableCatalogRow).map((r) => enrichProduct(r, false));
}

export async function getProductBySlug(
  slug: string
): Promise<EnrichedProduct | null> {
  const row = await db.product.findUnique({
    where: { slug },
    include: PRODUCT_INCLUDE,
  });
  if (!row || !isSellableCatalogRow(row)) return null;
  return enrichProduct(row, false);
}

export async function listAdminProducts(
  includeCost: boolean
): Promise<EnrichedProduct[]> {
  const rows = await db.product.findMany({
    include: PRODUCT_INCLUDE,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((r) => enrichProduct(r, includeCost));
}

export async function createProduct(
  input: z.infer<typeof createProductSchema>
): Promise<EnrichedProduct> {
  const { bundleComponents, ...data } = input;
  const created = await db.product.create({
    data: {
      ...data,
      bundleComponents:
        data.isBundle && bundleComponents?.length
          ? {
              create: bundleComponents.map((c) => ({
                childProductId: c.childProductId,
                quantity: c.quantity,
              })),
            }
          : undefined,
    },
    include: PRODUCT_INCLUDE,
  });
  return enrichProduct(created, true);
}

export async function updateProduct(
  id: string,
  input: z.infer<typeof updateProductSchema>
): Promise<EnrichedProduct> {
  const { bundleComponents, ...data } = input;
  const updated = await db.$transaction(async (tx) => {
    if (bundleComponents !== undefined) {
      await tx.bundleItem.deleteMany({ where: { parentProductId: id } });
      if (bundleComponents.length > 0) {
        await tx.bundleItem.createMany({
          data: bundleComponents.map((c) => ({
            parentProductId: id,
            childProductId: c.childProductId,
            quantity: c.quantity,
          })),
        });
      }
    }
    return tx.product.update({
      where: { id },
      data,
      include: PRODUCT_INCLUDE,
    });
  });
  return enrichProduct(updated, true);
}

export async function adjustProductStock(params: {
  productId: string;
  deltaQty: number;
  type: "ADJUST_IN" | "ADJUST_OUT" | "ADJUST";
  reason: string;
  actorId: string;
}) {
  if (!Number.isInteger(params.deltaQty) || params.deltaQty === 0) {
    throw new Error("จำนวนที่ปรับต้องเป็นจำนวนเต็มที่ไม่เป็น 0");
  }
  if (params.type === "ADJUST_IN" && params.deltaQty <= 0) {
    throw new Error("Adjust-IN ต้องระบุจำนวนเป็นค่าบวก (+)");
  }
  if (params.type === "ADJUST_OUT" && params.deltaQty >= 0) {
    throw new Error("Adjust-OUT ต้องระบุจำนวนเป็นค่าลบ (-)");
  }

  const normalizedType =
    params.type === "ADJUST"
      ? params.deltaQty > 0
        ? "ADJUST_IN"
        : "ADJUST_OUT"
      : params.type;

  return db.$transaction(async (tx) => {
    const prod = await tx.product.findUnique({ where: { id: params.productId } });
    if (!prod) throw new Error("ไม่พบสินค้านี้");
    if (prod.isBundle) throw new Error("สินค้าเซ็ตคำนวณสต็อกจากสินค้าลูกโดยอัตโนมัติ");
    const nextQty = prod.stockQty + params.deltaQty;
    if (nextQty < 0) throw new Error("สต็อกคงเหลือไม่สามารถติดลบได้");

    const updated = await tx.product.update({
      where: { id: params.productId },
      data: { stockQty: nextQty },
    });
    await tx.stockMovement.create({
      data: {
        productId: params.productId,
        deltaQty: params.deltaQty,
        type: normalizedType,
        reason: params.reason,
        actorId: params.actorId,
      },
    });
    return updated;
  });
}

export async function deleteProduct(id: string): Promise<void> {
  const existing = await db.product.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          orderItems: true,
          includedInBundles: true,
          purchaseOrderItems: true,
        },
      },
    },
  });
  if (!existing) {
    throw new Error("ไม่พบสินค้าที่ต้องการลบ");
  }
  if (existing._count.orderItems > 0) {
    throw new Error(
      "ไม่สามารถลบสินค้านี้ได้เนื่องจากมีประวัติการสั่งซื้อแล้ว กรุณาปิดการขายแทน"
    );
  }
  if (existing._count.purchaseOrderItems > 0) {
    throw new Error(
      "ไม่สามารถลบสินค้านี้ได้เนื่องจากมีประวัติใบสั่งซื้อ (PO) แล้ว กรุณาปิดการขายแทน"
    );
  }
  if (existing._count.includedInBundles > 0) {
    throw new Error(
      "สินค้านี้เป็นส่วนประกอบในสินค้าเซ็ตอยู่ กรุณาปิดการขายแทน"
    );
  }
  await db.product.delete({ where: { id } });
}
