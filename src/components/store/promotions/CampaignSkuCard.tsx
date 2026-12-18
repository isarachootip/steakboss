import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PromotionItemDto } from "@/domain/promotion-types";
import { buildCampaignProductHref } from "@/domain/campaign-pricing";
import { formatBaht } from "@/lib/format";

interface CampaignSkuCardProps {
  item: PromotionItemDto;
  index: number;
  promotionId: string;
}

export function CampaignSkuCard({
  item,
  index,
  promotionId,
}: CampaignSkuCardProps) {
  const hasDiscount = item.promoPriceBaht < item.regularPriceBaht;

  return (
    <Link
      href={buildCampaignProductHref(item.productSlug, promotionId)}
      className="group block rounded-2xl border border-sb-line bg-sb-panel p-3.5 hover:border-sb-gold/60 transition"
    >
      <div className="w-full aspect-[16/10] rounded-xl overflow-hidden bg-black mb-3">
        <img
          src={item.productImage}
          alt={item.productName}
          className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
          loading="lazy"
        />
      </div>

      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <h3 className="font-display text-lg font-extrabold text-sb-ink group-hover:text-sb-gold2 transition leading-snug">
            {index + 1}. {item.productName}
          </h3>
          <div className="flex items-baseline gap-2.5">
            {hasDiscount && (
              <span className="text-base font-bold text-sb-mute line-through decoration-red-500 decoration-2">
                {formatBaht(item.regularPriceBaht)}
              </span>
            )}
            <span className="font-display text-2xl sm:text-3xl font-black text-sb-orange">
              {formatBaht(item.promoPriceBaht)}
            </span>
          </div>
        </div>

        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-sb-gold text-[#1a1205] text-xs font-display font-bold px-3.5 py-1.5 shrink-0">
          สั่งเลย
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </Link>
  );
}
