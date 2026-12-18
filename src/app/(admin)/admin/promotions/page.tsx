import { db } from "@/lib/db";
import { listAllPromotions } from "@/services/promotion.service";
import { PromotionListClient } from "@/components/admin/promotions/PromotionListClient";
import { PromotionProductLinker } from "@/components/admin/promotions/PromotionProductLinker";
import { requireAdminPromotionPageAccess } from "./_guard";

export const dynamic = "force-dynamic";

export default async function AdminPromotionsPage() {
  await requireAdminPromotionPageAccess();

  const [promotions, rawProducts] = await Promise.all([
    listAllPromotions(),
    db.product.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        sku: true,
        name: true,
        priceBaht: true,
        promotionPriceBaht: true,
        promotionStart: true,
        promotionEnd: true,
      },
    }),
  ]);

  const products = rawProducts.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    priceBaht: Number(p.priceBaht),
    promotionPriceBaht:
      p.promotionPriceBaht !== null ? Number(p.promotionPriceBaht) : null,
    promotionStart: p.promotionStart ? p.promotionStart.toISOString() : null,
    promotionEnd: p.promotionEnd ? p.promotionEnd.toISOString() : null,
  }));

  const hasLineToken = Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim());

  return (
    <div className="space-y-8">
      <PromotionListClient
        promotions={promotions}
        hasLineToken={hasLineToken}
      />
      <PromotionProductLinker products={products} />
    </div>
  );
}
