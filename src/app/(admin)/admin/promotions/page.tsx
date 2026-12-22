import { listAllPromotions } from "@/services/promotion.service";
import { PromotionListClient } from "@/components/admin/promotions/PromotionListClient";
import { PromotionProductLinker } from "@/components/admin/promotions/PromotionProductLinker";
import { requireAdminPromotionPageAccess } from "./_guard";
import { listPromotionAdminProducts } from "./_products";

export const dynamic = "force-dynamic";

export default async function AdminPromotionsPage() {
  await requireAdminPromotionPageAccess();

  const [promotions, products] = await Promise.all([
    listAllPromotions(),
    listPromotionAdminProducts(),
  ]);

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
