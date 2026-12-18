import { db } from "@/lib/db";
import { getPromotionStatus } from "@/domain/promotion-rules";
import type { PromotionDto } from "@/domain/promotion-types";
import { mapPromotionRowToDto, PROMOTION_INCLUDE } from "./promotion-mapper";

export type PromotionTx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export async function reconcileProductPromoPrices(
  tx: PromotionTx,
  productIds: readonly string[],
  now: Date = new Date()
): Promise<void> {
  const uniqueIds = [...new Set(productIds)];
  if (uniqueIds.length === 0) return;

  const activeItems = await tx.promotionItem.findMany({
    where: {
      productId: { in: uniqueIds },
      promotion: { isActive: true, archivedAt: null },
    },
    include: {
      promotion: {
        select: {
          isActive: true,
          archivedAt: true,
          startDate: true,
          endDate: true,
          sortOrder: true,
          updatedAt: true,
        },
      },
    },
    orderBy: [
      { promotion: { sortOrder: "asc" } },
      { promotion: { updatedAt: "desc" } },
    ],
  });

  const bestByProduct = new Map<
    string,
    { promoPriceBaht: number; startDate: Date | null; endDate: Date | null }
  >();

  for (const item of activeItems) {
    if (bestByProduct.has(item.productId)) continue;
    const status = getPromotionStatus(item.promotion, now);
    if (status === "ACTIVE" || status === "SCHEDULED") {
      bestByProduct.set(item.productId, {
        promoPriceBaht: item.promoPriceBaht,
        startDate: item.promotion.startDate,
        endDate: item.promotion.endDate,
      });
    }
  }

  for (const productId of uniqueIds) {
    const replacement = bestByProduct.get(productId);
    await tx.product.update({
      where: { id: productId },
      data: replacement
        ? {
            promotionPriceBaht: replacement.promoPriceBaht,
            promotionStart: replacement.startDate,
            promotionEnd: replacement.endDate,
          }
        : {
            promotionPriceBaht: null,
            promotionStart: null,
            promotionEnd: null,
          },
    });
  }
}

export async function archivePromotion(id: string): Promise<PromotionDto | null> {
  const archived = await db.$transaction(async (tx) => {
    const existing = await tx.promotion.findUnique({
      where: { id },
      include: { items: { select: { productId: true } } },
    });
    if (!existing) return null;

    const updated = await tx.promotion.update({
      where: { id },
      data: { isActive: false, archivedAt: new Date() },
      include: PROMOTION_INCLUDE,
    });

    await reconcileProductPromoPrices(
      tx,
      existing.items.map((item) => item.productId)
    );
    return updated;
  });

  return archived ? mapPromotionRowToDto(archived) : null;
}

export async function restorePromotion(id: string): Promise<PromotionDto | null> {
  const restored = await db.$transaction(async (tx) => {
    const existing = await tx.promotion.findUnique({
      where: { id },
      include: { items: { select: { productId: true } } },
    });
    if (!existing) return null;

    const updated = await tx.promotion.update({
      where: { id },
      data: { archivedAt: null, isActive: true },
      include: PROMOTION_INCLUDE,
    });

    await reconcileProductPromoPrices(
      tx,
      existing.items.map((item) => item.productId)
    );
    return updated;
  });

  return restored ? mapPromotionRowToDto(restored) : null;
}
