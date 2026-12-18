import { db } from "@/lib/db";
import {
  filterActivePromotions,
  filterPublicPromotions,
} from "@/domain/promotion-rules";
import type {
  PromotionDto,
  ValidatedPromotionInput,
} from "@/domain/promotion-types";
import {
  enrichProduct,
  PRODUCT_INCLUDE,
  type EnrichedProduct,
} from "./product-mapper";
import { mapPromotionRowToDto, PROMOTION_INCLUDE } from "./promotion-mapper";
import { reconcileProductPromoPrices } from "./promotion-lifecycle.service";

export async function listAllPromotions(): Promise<PromotionDto[]> {
  const rows = await db.promotion.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: PROMOTION_INCLUDE,
  });
  return rows.map(mapPromotionRowToDto);
}

export async function listActivePromotions(
  now: Date = new Date()
): Promise<PromotionDto[]> {
  const rows = await db.promotion.findMany({
    where: { isActive: true, archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: PROMOTION_INCLUDE,
  });
  return filterActivePromotions(rows, now).map(mapPromotionRowToDto);
}

export async function listPublicPromotions(
  now: Date = new Date()
): Promise<PromotionDto[]> {
  const rows = await db.promotion.findMany({
    where: { isActive: true, archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: PROMOTION_INCLUDE,
  });
  return filterPublicPromotions(rows, now).map(mapPromotionRowToDto);
}

export async function getPromotionById(id: string): Promise<PromotionDto | null> {
  const row = await db.promotion.findUnique({
    where: { id },
    include: PROMOTION_INCLUDE,
  });
  return row ? mapPromotionRowToDto(row) : null;
}

export async function getPromotionsByIds(
  ids: readonly string[]
): Promise<PromotionDto[]> {
  const rows = await db.promotion.findMany({
    where: { id: { in: [...ids] } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: PROMOTION_INCLUDE,
  });
  return rows.map(mapPromotionRowToDto);
}

export async function createPromotion(
  data: ValidatedPromotionInput
): Promise<PromotionDto> {
  const { items, ...scalarData } = data;

  const created = await db.$transaction(async (tx) => {
    const promo = await tx.promotion.create({
      data: {
        ...scalarData,
        items: items.length > 0 ? { create: items } : undefined,
      },
      include: PROMOTION_INCLUDE,
    });
    if (items.length > 0) {
      await reconcileProductPromoPrices(
        tx,
        items.map((i) => i.productId)
      );
    }
    return promo;
  });

  return mapPromotionRowToDto(created);
}

export async function updatePromotion(
  id: string,
  data: ValidatedPromotionInput
): Promise<PromotionDto> {
  const { items, ...scalarData } = data;

  const updated = await db.$transaction(async (tx) => {
    const prevItems = await tx.promotionItem.findMany({
      where: { promotionId: id },
      select: { productId: true },
    });
    await tx.promotionItem.deleteMany({ where: { promotionId: id } });
    const promo = await tx.promotion.update({
      where: { id },
      data: {
        ...scalarData,
        archivedAt: scalarData.isActive ? null : undefined,
        items: items.length > 0 ? { create: items } : undefined,
      },
      include: PROMOTION_INCLUDE,
    });
    const affectedIds = [
      ...prevItems.map((i) => i.productId),
      ...items.map((i) => i.productId),
    ];
    await reconcileProductPromoPrices(tx, affectedIds);
    return promo;
  });

  return mapPromotionRowToDto(updated);
}

export async function applyBulkPromotionPrice(input: {
  productIds: readonly string[];
  promotionPriceBaht: number | null;
  promotionStart: Date | null;
  promotionEnd: Date | null;
}): Promise<number> {
  const result = await db.product.updateMany({
    where: { id: { in: [...input.productIds] } },
    data: {
      promotionPriceBaht: input.promotionPriceBaht,
      promotionStart: input.promotionStart,
      promotionEnd: input.promotionEnd,
    },
  });
  return result.count;
}

export async function listDiscountedProducts(
  now: Date = new Date()
): Promise<EnrichedProduct[]> {
  const rows = await db.product.findMany({
    where: { isActive: true, promotionPriceBaht: { not: null } },
    orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
    include: PRODUCT_INCLUDE,
  });

  return rows
    .filter((row) => !(row.isBundle && row.bundleComponents.some((b) => !b.child.isActive)))
    .map((row) => enrichProduct(row, false, now))
    .filter((p) => p.isOnPromotion);
}
