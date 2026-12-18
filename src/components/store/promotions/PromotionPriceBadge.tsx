import { Clock, Tag } from "lucide-react";

interface PromotionPriceBadgeProps {
  title: string;
  status?: "ACTIVE" | "SCHEDULED";
}

export function PromotionPriceBadge({
  title,
  status,
}: PromotionPriceBadgeProps) {
  return (
    <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-sb-orange/50 bg-sb-orange/15 px-3.5 py-2 text-xs font-bold text-sb-ink">
      <span className="inline-flex items-center gap-1.5 text-sb-orange">
        <Tag className="h-3.5 w-3.5" />
        ราคาโปรโมชัน: {title}
      </span>
      {status === "SCHEDULED" && (
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
          <Clock className="h-3 w-3" />
          สั่งล่วงหน้า
        </span>
      )}
    </div>
  );
}
