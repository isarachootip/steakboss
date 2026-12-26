"use client";

import { useState } from "react";
import { BookOpenCheck, Mic } from "lucide-react";
import type {
  VoiceKmEntryDto,
  VoiceMenuMaskAdminRow,
} from "@/schemas/voice-km.schema";
import { VoiceKmManager } from "./VoiceKmManager";
import { VoiceMenuMaskManager } from "./VoiceMenuMaskManager";

type ActiveTab = "masks" | "km";

export function VoiceKmWorkspace({
  initialMasks,
  initialEntries,
  publishedGuidesCount,
  activePromotionsCount,
}: {
  initialMasks: VoiceMenuMaskAdminRow[];
  initialEntries: VoiceKmEntryDto[];
  publishedGuidesCount: number;
  activePromotionsCount: number;
}) {
  const [tab, setTab] = useState<ActiveTab>("masks");
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-3xl">
          Voice Menu Mask &amp; Voice KM (น้อง Jessy)
        </h1>
        <p className="text-sm text-sb-mute mt-1">
          Voicebot (น้อง Jessy) ใช้{" "}
          <strong className="text-sb-ink">โปรโมชันที่กำลังใช้งาน ({activePromotionsCount} แคมเปญ)</strong>{" "}
          และ <strong className="text-sb-ink">สินค้าที่บันทึก Voice Menu Mask / KM</strong> เป็นเมนูแนะนำหลัก
          และค้นหาเสริม (Search Fallback) จากสินค้าที่เปิดขายจริงได้เมื่อลูกค้าถามหาเมนูอื่น
          (ยกเว้นรายการที่กดซ่อนไว้ โดยไม่กระทบราคาหรือสต็อกสินค้าจริง)
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-sb-panel2 border border-sb-pink/40 px-4 py-2.5 text-sm text-sb-pink2">
          {notice}
        </div>
      )}

      <div className="inline-flex flex-wrap gap-2 p-1.5 rounded-2xl bg-sb-panel border border-sb-line">
        <button
          type="button"
          onClick={() => setTab("masks")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-display font-bold transition ${
            tab === "masks"
              ? "bg-sb-pink text-[#1a1205]"
              : "text-sb-ink hover:bg-sb-panel2"
          }`}
        >
          <Mic className="w-4 h-4" />
          Voice Menu Mask ({initialMasks.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("km")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-display font-bold transition ${
            tab === "km"
              ? "bg-sb-pink text-[#1a1205]"
              : "text-sb-ink hover:bg-sb-panel2"
          }`}
        >
          <BookOpenCheck className="w-4 h-4" />
          Voice KM / FAQ ({initialEntries.length})
        </button>
      </div>

      {tab === "masks" ? (
        <VoiceMenuMaskManager
          initialMasks={initialMasks}
          activePromotionsCount={activePromotionsCount}
          onNotify={setNotice}
        />
      ) : (
        <VoiceKmManager
          initialEntries={initialEntries}
          publishedGuidesCount={publishedGuidesCount}
          activePromotionsCount={activePromotionsCount}
          onNotify={setNotice}
        />
      )}
    </div>
  );
}
