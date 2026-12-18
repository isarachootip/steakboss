import Link from "next/link";
import { ArrowRight, Calendar, Clock, Sparkles } from "lucide-react";
import { getPromotionStatus } from "@/domain/promotion-rules";
import type { PromotionDto } from "@/domain/promotion-types";
import {
  appendPromotionIdToActionUrl,
  buildCampaignProductHref,
} from "@/domain/campaign-pricing";
import { formatBaht } from "@/lib/format";

interface PromotionCardGridProps {
  promotions: readonly PromotionDto[];
}

function formatPeriod(start: string | null, end: string | null): string | null {
  const fmt = (iso: string | null): string | null => {
    if (!iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? null
      : d.toLocaleDateString("th-TH", {
          day: "numeric",
          month: "short",
          year: "2-digit",
        });
  };
  const s = fmt(start);
  const e = fmt(end);
  if (s && e) return `${s} – ${e}`;
  if (s) return `เริ่ม ${s}`;
  if (e) return `ถึง ${e}`;
  return null;
}

export function PromotionCardGrid({ promotions }: PromotionCardGridProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {promotions.map((promo) => {
        const rawHref = promo.actionUrl?.trim() || `/promotions/${promo.id}`;
        const href = appendPromotionIdToActionUrl(rawHref, promo.id);
        const isExternal = /^https?:\/\//i.test(href);
        const period = formatPeriod(promo.startDate, promo.endDate);
        const status = getPromotionStatus(promo);

        return (
          <article
            key={promo.id}
            className="group bg-sb-panel rounded-2xl overflow-hidden border border-sb-line hover:border-sb-gold/60 transition flex flex-col"
          >
            <Link
              href={href}
              target={isExternal ? "_blank" : undefined}
              rel={isExternal ? "noopener noreferrer" : undefined}
              className="relative w-full aspect-square bg-black overflow-hidden block"
            >
              <img
                src={promo.imageUrl}
                alt={promo.title}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                loading="lazy"
              />
              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                {promo.badgeText && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-600 text-white text-xs font-bold px-3 py-1 shadow-md">
                    <Sparkles className="w-3.5 h-3.5" />
                    {promo.badgeText}
                  </span>
                )}
                {status === "SCHEDULED" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-600 text-white text-xs font-bold px-3 py-1 shadow-md">
                    <Clock className="w-3.5 h-3.5" />
                    เร็วๆ นี้ / สั่งล่วงหน้า
                  </span>
                )}
              </div>
            </Link>

            <div className="p-5 flex-1 flex flex-col">
              <h3 className="font-display text-lg font-bold text-sb-ink leading-snug mb-1 group-hover:text-sb-gold2 transition">
                {promo.title}
              </h3>
              {promo.subtitle && (
                <p className="text-sm font-medium text-sb-gold2 mb-2">
                  {promo.subtitle}
                </p>
              )}

              {promo.items.length > 0 && (
                <div className="flex flex-wrap gap-1.5 my-2">
                  {promo.items.map((item) => (
                    <Link
                      key={item.id}
                      href={buildCampaignProductHref(item.productSlug, promo.id)}
                      className="text-xs bg-sb-orange/15 hover:bg-sb-orange/25 text-sb-orange border border-sb-orange/40 rounded-md px-2 py-0.5 font-semibold transition"
                    >
                      {item.productName} {formatBaht(item.promoPriceBaht)}
                    </Link>
                  ))}
                </div>
              )}

              {promo.description && (
                <p className="text-sm text-sb-mute line-clamp-2 mb-3">
                  {promo.description}
                </p>
              )}

              <div className="mt-auto space-y-3 pt-3 border-t border-sb-line">
                {period && (
                  <div className="flex items-center gap-1.5 text-xs text-sb-mute">
                    <Calendar className="w-3.5 h-3.5 text-sb-gold" />
                    <span>{period}</span>
                  </div>
                )}
                <Link
                  href={href}
                  target={isExternal ? "_blank" : undefined}
                  rel={isExternal ? "noopener noreferrer" : undefined}
                  className="sb-btn w-full min-h-[42px] text-sm"
                >
                  <span>{promo.actionLabel || "ดูรายละเอียดแคมเปญ"}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
