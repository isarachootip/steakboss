import type { db } from "@/lib/db";
import type { PromotionDto } from "@/domain/promotion-types";

export const PROMOTION_INCLUDE = {
  items: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      product: {
        select: {
          id: true,
          slug: true,
          name: true,
          priceBaht: true,
          platedImgUrl: true,
        },
      },
    },
  },
} as const;

export type PromotionRow = Awaited<
  ReturnType<typeof db.promotion.findMany<{ include: typeof PROMOTION_INCLUDE }>>
>[number];

export function mapPromotionRowToDto(row: PromotionRow): PromotionDto {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    badgeText: row.badgeText,
    bannerTitle: row.bannerTitle,
    description: row.description,
    footerText: row.footerText,
    lineOrderUrl: row.lineOrderUrl,
    imageUrl: row.imageUrl,
    actionLabel: row.actionLabel,
    actionUrl: row.actionUrl,
    startDate: row.startDate ? row.startDate.toISOString() : null,
    endDate: row.endDate ? row.endDate.toISOString() : null,
    isActive: row.isActive,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    sortOrder: row.sortOrder,
    items: row.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productSlug: item.product.slug,
      productName: item.product.name,
      productImage: item.product.platedImgUrl,
      regularPriceBaht: Math.round(Number(item.product.priceBaht)),
      promoPriceBaht: Math.round(Number(item.promoPriceBaht)),
      sortOrder: item.sortOrder,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
