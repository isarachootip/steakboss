import { db } from "@/lib/db";

export interface AdminPromotionProductItem {
  id: string;
  sku: string;
  name: string;
  priceBaht: number;
  image: string;
  categoryId: string;
  categoryName: string;
  categorySortOrder: number;
  promotionPriceBaht: number | null;
  promotionStart: string | null;
  promotionEnd: string | null;
}

export async function listPromotionAdminProducts(): Promise<AdminPromotionProductItem[]> {
  const rows = await db.product.findMany({
    where: { isActive: true },
    orderBy: [
      { category: { sortOrder: "asc" } },
      { sortOrder: "asc" },
      { name: "asc" },
    ],
    select: {
      id: true,
      sku: true,
      name: true,
      priceBaht: true,
      platedImgUrl: true,
      promotionPriceBaht: true,
      promotionStart: true,
      promotionEnd: true,
      category: {
        select: {
          id: true,
          name: true,
          sortOrder: true,
        },
      },
    },
  });

  return rows.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    priceBaht: Math.round(Number(p.priceBaht)),
    image: p.platedImgUrl,
    categoryId: p.category.id,
    categoryName: p.category.name,
    categorySortOrder: p.category.sortOrder,
    promotionPriceBaht:
      p.promotionPriceBaht !== null ? Math.round(Number(p.promotionPriceBaht)) : null,
    promotionStart: p.promotionStart ? p.promotionStart.toISOString() : null,
    promotionEnd: p.promotionEnd ? p.promotionEnd.toISOString() : null,
  }));
}
