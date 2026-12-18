import type { Metadata } from "next";
import Link from "next/link";
import { Flame, Megaphone, ShoppingBag } from "lucide-react";
import {
  listDiscountedProducts,
  listPublicPromotions,
} from "@/services/promotion.service";
import { ProductCard } from "@/components/store/ProductCard";
import { PromotionCardGrid } from "@/components/store/promotions/PromotionCardGrid";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "โปรโมชันและดีลพิเศษ — SteakBoss DC",
  description: "รวมแคมเปญโปรโมชันและสินค้าลดราคาพิเศษจาก SteakBoss DC ส่งรถเย็นทั่วประเทศ",
};

export default async function StorePromotionsPage() {
  const [promotions, discountedProducts] = await Promise.all([
    listPublicPromotions(),
    listDiscountedProducts(),
  ]);

  const hasContent = promotions.length > 0 || discountedProducts.length > 0;

  return (
    <div className="min-h-screen pb-20">
      <section className="border-b border-sb-line bg-gradient-to-r from-sb-bgDeep via-sb-panel to-sb-bgDeep py-12 sm:py-16">
        <div className="max-w-3xl mx-auto px-4 text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-sb-gold/20 border border-sb-gold/40 text-sb-gold2 px-4 py-1 text-xs font-bold tracking-wide uppercase">
            <Megaphone className="w-3.5 h-3.5" />
            SteakBoss Special Campaigns
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
            โปรโมชัน &amp; ดีลราคาพิเศษ
          </h1>
          <p className="text-sm sm:text-base text-sb-mute">
            สเต๊กแช่แข็งเกรดพรีเมียมราคาพิเศษจากโรงงาน ส่งรถควบคุมอุณหภูมิ -18°C ทั่วประเทศ
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-10 space-y-14">
        {promotions.length > 0 && (
          <section className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                <Flame className="w-6 h-6 text-sb-orange" />
                แคมเปญโปรโมชัน
              </h2>
              <span className="text-xs font-bold text-sb-gold2 bg-sb-gold/15 border border-sb-gold/40 px-3 py-1 rounded-full">
                {promotions.length} แคมเปญ
              </span>
            </div>
            <PromotionCardGrid promotions={promotions} />
          </section>
        )}

        {discountedProducts.length > 0 && (
          <section className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                <ShoppingBag className="w-6 h-6 text-sb-orange" />
                สินค้าลดราคาพิเศษ (Hot Deals)
              </h2>
              <Link href="/#menu" className="sb-btn-ghost min-h-[36px] text-xs px-4">
                ดูเมนูทั้งหมด
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {discountedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        )}

        {!hasContent && (
          <div className="sb-panel p-12 text-center max-w-xl mx-auto space-y-4">
            <Megaphone className="w-12 h-12 text-sb-gold mx-auto" />
            <h2 className="font-display text-xl font-bold">
              ยังไม่มีแคมเปญโปรโมชันในขณะนี้
            </h2>
            <p className="text-sm text-sb-mute">
              แวะชมเมนูสเต๊กแช่แข็งและโปรราคาส่งคละได้ 10 แพ็คขึ้นไปได้ที่หน้าร้าน
            </p>
            <Link href="/#menu" className="sb-btn">
              เลือกดูเมนูทั้งหมด
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
