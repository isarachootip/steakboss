import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/services/settings.service";
import { PromotionForm } from "@/components/admin/promotions/PromotionForm";
import { requireAdminPromotionPageAccess } from "../_guard";

export const dynamic = "force-dynamic";

export default async function NewAdminPromotionPage() {
  await requireAdminPromotionPageAccess();

  const [rawProducts, settings] = await Promise.all([
    db.product.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        sku: true,
        name: true,
        priceBaht: true,
        platedImgUrl: true,
      },
    }),
    getStoreSettings(),
  ]);

  const products = rawProducts.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    priceBaht: Number(p.priceBaht),
    image: p.platedImgUrl,
  }));

  return (
    <div className="space-y-5">
      <Link
        href="/admin/promotions"
        className="inline-flex items-center gap-1.5 text-sm text-sb-mute hover:text-sb-ink"
      >
        <ArrowLeft className="w-4 h-4" /> กลับไปหน้ารวมแคมเปญโปรโมชัน
      </Link>
      <div>
        <h1 className="font-display text-2xl font-extrabold">สร้างแคมเปญโปรโมชันใหม่</h1>
        <p className="text-sm text-sb-mute">
          กำหนดข้อมูลแคมเปญ ผูกสินค้า (SKU) ราคาพิเศษ และช่วงเวลาแสดงผล
        </p>
      </div>
      <PromotionForm products={products} defaultLineUrl={settings.lineOaUrl} />
    </div>
  );
}
