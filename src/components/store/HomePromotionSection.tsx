import Link from "next/link";
import { ArrowRight, Flame, Megaphone } from "lucide-react";
import type { PromotionDto } from "@/domain/promotion-types";
import type { EnrichedProduct } from "@/services/product.service";
import { ProductCard } from "./ProductCard";
import { PromotionCardGrid } from "./promotions/PromotionCardGrid";

interface HomePromotionSectionProps {
  promotions: readonly PromotionDto[];
  discountedProducts: readonly EnrichedProduct[];
}

export function HomePromotionSection({
  promotions,
  discountedProducts,
}: HomePromotionSectionProps) {
  const featuredPromotions = promotions.slice(0, 3);
  const hotDeals = discountedProducts.slice(0, 4);

  if (featuredPromotions.length === 0 && hotDeals.length === 0) {
    return null;
  }

  return (
    <section
      id="promotions"
      className="py-12 sm:py-16 px-4 sm:px-6 border-b border-sb-line bg-gradient-to-b from-sb-bgDeep via-sb-bg to-sb-bg"
    >
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-sb-gold/20 border border-sb-gold/40 text-sb-gold2 px-3 py-0.5 text-xs font-bold tracking-wide uppercase">
              <Megaphone className="w-3.5 h-3.5" />
              SteakBoss Special Deals
            </div>
            <h2 className="font-display font-extrabold text-2xl sm:text-4xl flex items-center gap-2">
              <Flame className="w-6 h-6 sm:w-7 sm:h-7 text-sb-orange shrink-0" />
              โปรโมชันแนะนำวันนี้
            </h2>
          </div>

          <Link
            href="/promotions"
            className="sb-btn-ghost min-h-[38px] text-xs sm:text-sm px-4 inline-flex items-center gap-1.5"
          >
            <span>ดูโปรโมชันทั้งหมด</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {featuredPromotions.length > 0 ? (
          <PromotionCardGrid promotions={featuredPromotions} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {hotDeals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
