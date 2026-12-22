import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getPromotionById } from "@/services/promotion.service";
import { getStoreSettings } from "@/services/settings.service";
import { PromotionForm } from "@/components/admin/promotions/PromotionForm";
import { requireAdminPromotionPageAccess } from "../_guard";
import { listPromotionAdminProducts } from "../_products";

export const dynamic = "force-dynamic";

export default async function EditAdminPromotionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPromotionPageAccess();
  const { id } = await params;

  const [promotion, products, settings] = await Promise.all([
    getPromotionById(id),
    listPromotionAdminProducts(),
    getStoreSettings(),
  ]);

  if (!promotion) notFound();

  return (
    <div className="space-y-5">
      <Link
        href="/admin/promotions"
        className="inline-flex items-center gap-1.5 text-sm text-sb-mute hover:text-sb-ink"
      >
        <ArrowLeft className="w-4 h-4" /> กลับไปหน้ารวมแคมเปญโปรโมชัน
      </Link>
      <div>
        <h1 className="font-display text-2xl font-extrabold">
          แก้ไขแคมเปญ: {promotion.title}
        </h1>
        <p className="text-sm text-sb-mute">
          ปรับรายละเอียด ผูก/ถอด SKU หรือตั้งช่วงเวลาใหม่
        </p>
      </div>
      <PromotionForm
        initialData={promotion}
        products={products}
        defaultLineUrl={settings.lineOaUrl}
      />
    </div>
  );
}
