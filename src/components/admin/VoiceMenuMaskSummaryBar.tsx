"use client";

import { AlertTriangle, Sparkles } from "lucide-react";

export interface VoiceMenuMaskSummaryBarProps {
  totalCount: number;
  inVoiceCount: number;
  activePromotionsCount: number;
  promoItemCount: number;
  savedMaskCount: number;
  pinnedCount: number;
  hiddenCount: number;
  missingPrimaryCategories: string[];
  prefilling: boolean;
  onAutoPrefill: () => void;
}

export function VoiceMenuMaskSummaryBar({
  totalCount,
  inVoiceCount,
  activePromotionsCount,
  promoItemCount,
  savedMaskCount,
  pinnedCount,
  hiddenCount,
  missingPrimaryCategories,
  prefilling,
  onAutoPrefill,
}: VoiceMenuMaskSummaryBarProps) {
  return (
    <div className="space-y-3">
      <div className="sb-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold">
            แนะนำหลัก (โปร + KM): {inVoiceCount}/{totalCount} เมนู
          </span>
          <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 font-semibold">
            โปรโมชัน: {activePromotionsCount} แคมเปญ ({promoItemCount} เมนู)
          </span>
          <span className="px-2.5 py-1 rounded-full bg-sb-panel2 text-sb-ink font-semibold">
            บันทึก KM แล้ว: {savedMaskCount}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-sb-pink/15 text-sb-pink2 font-semibold">
            ปักหมุด: {pinnedCount}/12
          </span>
          <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 font-semibold">
            ซ่อนจาก Voicebot: {hiddenCount}
          </span>
        </div>

        <button
          type="button"
          disabled={prefilling}
          onClick={onAutoPrefill}
          className="sb-btn px-4 py-2 text-xs font-bold"
        >
          <Sparkles className="w-4 h-4" />
          <span>{prefilling ? "กำลังสร้าง Mask..." : "Auto-Generate Mask เบื้องต้น"}</span>
        </button>
      </div>

      {missingPrimaryCategories.length > 0 && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-amber-100">
              หมวดที่ยังไม่มีเมนูแนะนำหลักใน Voicebot ({missingPrimaryCategories.join(", ")}):
            </strong>{" "}
            น้อง Jessy จะค้นหาเสริม (Search Fallback) จากสินค้าที่เปิดขายจริงให้อัตโนมัติเมื่อลูกค้าถาม
            — หากต้องการตั้งชื่อเรียกเสียง คำพ้อง หรือดันเป็นเมนูแนะนำหลัก สามารถกดบันทึก Mask หรือกด{" "}
            <span className="font-semibold text-amber-100">Auto-Generate Mask เบื้องต้น</span> ได้เลย
          </p>
        </div>
      )}
    </div>
  );
}
