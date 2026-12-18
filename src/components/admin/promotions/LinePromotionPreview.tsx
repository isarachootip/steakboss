"use client";

import type { PromotionDto } from "@/domain/promotion-types";
import type { LinePromotionFormat } from "@/domain/line-promotion-types";
import { LINE_IMAGE_CAROUSEL_LABEL_MAX } from "@/domain/line-promotion-builder";

interface LinePromotionPreviewProps {
  promotions: readonly PromotionDto[];
  format: LinePromotionFormat;
}

export function LinePromotionPreview({
  promotions,
  format,
}: LinePromotionPreviewProps) {
  return (
    <div className="rounded-xl bg-[#5c78a3] p-3 overflow-x-auto border border-sb-line">
      <div className="text-[11px] text-white/90 font-semibold mb-2">
        ตัวอย่างในห้องแชท LINE (
        {format === "image_carousel" ? "Image Carousel" : "Flex Carousel"})
      </div>
      <div className="flex gap-2.5 pb-1">
        {promotions.map((promo) => {
          const shortLabel = Array.from(promo.actionLabel || "คลิก")
            .slice(0, LINE_IMAGE_CAROUSEL_LABEL_MAX)
            .join("");

          if (format === "image_carousel") {
            return (
              <div
                key={promo.id}
                className="relative w-40 h-40 shrink-0 rounded-xl overflow-hidden bg-black shadow-md"
              >
                <img
                  src={promo.imageUrl}
                  alt={promo.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 bg-black/70 text-white text-xs font-semibold px-4 py-1 rounded-full whitespace-nowrap">
                  {shortLabel}
                </div>
              </div>
            );
          }

          return (
            <div
              key={promo.id}
              className="w-44 shrink-0 rounded-xl overflow-hidden bg-white text-slate-900 shadow-md flex flex-col"
            >
              <div className="w-full aspect-square bg-slate-100 overflow-hidden">
                <img
                  src={promo.imageUrl}
                  alt={promo.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-2.5 flex-1 space-y-1">
                {promo.badgeText && (
                  <p className="text-[10px] font-bold text-red-600 uppercase truncate">
                    {promo.badgeText}
                  </p>
                )}
                <p className="text-xs font-bold text-slate-900 line-clamp-2">
                  {promo.title}
                </p>
                {promo.subtitle && (
                  <p className="text-[11px] text-slate-600 line-clamp-1">
                    {promo.subtitle}
                  </p>
                )}
              </div>
              <div className="px-2.5 pb-2.5">
                <div className="w-full py-1.5 rounded-md bg-amber-600 text-white text-center text-xs font-semibold">
                  {promo.actionLabel || "คลิก"}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
