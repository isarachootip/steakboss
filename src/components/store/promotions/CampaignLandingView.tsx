import Link from "next/link";
import { ArrowLeft, Calendar, Clock } from "lucide-react";
import { getPromotionStatus } from "@/domain/promotion-rules";
import type { PromotionDto } from "@/domain/promotion-types";
import { CampaignSkuCard } from "./CampaignSkuCard";

interface CampaignLandingViewProps {
  promotion: PromotionDto;
  defaultLineUrl: string;
}

function formatPeriod(start: string | null, end: string | null): string | null {
  const fmt = (iso: string | null): string | null => {
    if (!iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? null
      : d.toLocaleDateString("th-TH", {
          day: "numeric",
          month: "long",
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

export function CampaignLandingView({
  promotion,
  defaultLineUrl,
}: CampaignLandingViewProps) {
  const status = getPromotionStatus(promotion);
  const period = formatPeriod(promotion.startDate, promotion.endDate);
  const lineUrl = promotion.lineOrderUrl?.trim() || defaultLineUrl;

  return (
    <div className="min-h-screen pb-20">
      <div className="max-w-5xl mx-auto px-4 pt-6 pb-3">
        <Link
          href="/promotions"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-sb-gold2 hover:text-sb-ink"
        >
          <ArrowLeft className="w-4 h-4" /> กลับไปหน้าโปรโมชันทั้งหมด
        </Link>
      </div>

      <div className="max-w-5xl mx-auto px-4">
        <div className="relative overflow-hidden rounded-3xl bg-sb-panel border border-sb-gold/40 shadow-2xl">
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-sb-gold/15 via-sb-orange/5 to-transparent" />

          <div className="relative z-10 px-5 sm:px-10 pt-8 pb-10 space-y-8">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="inline-block rounded-full bg-[#06C755] px-7 sm:px-12 py-2.5 text-white font-display text-xl sm:text-3xl font-extrabold shadow-lg tracking-tight">
                {promotion.bannerTitle || "สั่งสเต๊กแช่แข็งราคาพิเศษ"}
              </div>
              <a
                href={lineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-base sm:text-lg font-bold text-sb-ink hover:text-[#06C755] transition"
              >
                <span>สั่งซื้อหรือสอบถามผ่าน LINE ได้เลย!</span>
                <span className="inline-flex items-center justify-center rounded-lg bg-[#06C755] px-2.5 py-0.5 text-xs font-extrabold text-white">
                  LINE
                </span>
              </a>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  {promotion.badgeText && (
                    <span className="inline-block rounded-full bg-red-600 px-5 py-1.5 text-sm sm:text-base font-extrabold text-white shadow-sm">
                      {promotion.badgeText}
                    </span>
                  )}
                  {status === "SCHEDULED" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-200 px-3 py-1 text-xs font-bold">
                      <Clock className="w-3.5 h-3.5" /> เปิดสั่งล่วงหน้า / เร็วๆ นี้
                    </span>
                  )}
                </div>

                <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-sb-ink leading-tight">
                  {promotion.title}
                </h1>

                {period && (
                  <div className="inline-flex items-center gap-2 rounded-xl bg-sb-panel2 border border-sb-gold/40 px-4 py-2 text-sm sm:text-base font-bold text-sb-gold2">
                    <Calendar className="w-5 h-5 text-sb-gold" />
                    <span>เฉพาะวันที่ {period}</span>
                  </div>
                )}

                {promotion.subtitle && (
                  <p className="text-xl sm:text-2xl font-bold text-sb-gold2 leading-snug">
                    {promotion.subtitle}
                  </p>
                )}

                {promotion.description && (
                  <p className="text-base text-sb-ink/85 whitespace-pre-line leading-relaxed">
                    {promotion.description}
                  </p>
                )}

                <div className="pt-2 flex flex-wrap gap-3">
                  <a
                    href={lineUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 min-h-[44px] rounded-full bg-[#06C755] hover:bg-[#05b34c] text-white font-display font-bold px-6 text-sm sm:text-base shadow-md transition"
                  >
                    สั่งผ่าน LINE OA
                  </a>
                  <Link href="/#menu" className="sb-btn text-sm sm:text-base">
                    ดูเมนูทั้งหมด
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                {promotion.items.length > 0 ? (
                  <div className="rounded-3xl bg-sb-bgDeep/90 p-4 sm:p-5 border border-sb-line space-y-4">
                    {promotion.items.map((item, idx) => (
                      <CampaignSkuCard
                        key={item.id}
                        item={item}
                        index={idx}
                        promotionId={promotion.id}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="w-full aspect-square rounded-3xl overflow-hidden border border-sb-line bg-black">
                    <img
                      src={promotion.imageUrl}
                      alt={promotion.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {promotion.footerText && (
            <div className="relative z-10 bg-gradient-to-r from-[#d4af37] via-[#f0cf70] to-[#d4af37] text-[#1a1205] px-6 py-4 text-center font-display text-lg sm:text-2xl font-extrabold">
              {promotion.footerText}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
