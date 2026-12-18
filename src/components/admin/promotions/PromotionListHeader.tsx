"use client";

import Link from "next/link";
import { ExternalLink, History, Megaphone, Plus, Send } from "lucide-react";

export type PromotionTab = "current" | "history";

interface PromotionListHeaderProps {
  activeTab: PromotionTab;
  currentCount: number;
  historyCount: number;
  selectedCount: number;
  onSwitchTab: (tab: PromotionTab) => void;
  onOpenLineDialog: () => void;
}

export function PromotionListHeader({
  activeTab,
  currentCount,
  historyCount,
  selectedCount,
  onSwitchTab,
  onOpenLineDialog,
}: PromotionListHeaderProps) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">
            จัดการแคมเปญโปรโมชัน (Campaigns)
          </h1>
          <p className="text-sm text-sb-mute">
            สร้างหน้าแคมเปญ + ผูก SKU ราคาพิเศษ + คัดลอกลิงก์ไปแปะ LINE หรือส่งเป็น LINE Carousel
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/promotions" target="_blank" className="sb-btn-dark text-xs">
            <ExternalLink className="w-4 h-4" /> ดูหน้ารวมโปรโมชัน
          </Link>
          <button
            type="button"
            disabled={activeTab !== "current" || selectedCount === 0}
            onClick={onOpenLineDialog}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#06C755] hover:bg-[#05b34c] text-white font-display font-bold text-xs disabled:opacity-40 disabled:pointer-events-none"
          >
            <Send className="w-4 h-4" />
            ส่งไป LINE OA ({selectedCount})
          </button>
          <Link href="/admin/promotions/new" className="sb-btn min-h-[40px] text-xs">
            <Plus className="w-4 h-4" /> สร้างแคมเปญใหม่
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-sb-line">
        <button
          type="button"
          onClick={() => onSwitchTab("current")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
            activeTab === "current"
              ? "border-sb-gold text-sb-gold2"
              : "border-transparent text-sb-mute hover:text-sb-ink"
          }`}
        >
          <Megaphone className="w-4 h-4" />
          ใช้งานอยู่ &amp; รอเริ่ม
          <span className="rounded-full bg-sb-gold/20 text-sb-gold2 px-2 py-0.5 text-xs">
            {currentCount}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onSwitchTab("history")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
            activeTab === "history"
              ? "border-sb-ink text-sb-ink"
              : "border-transparent text-sb-mute hover:text-sb-ink"
          }`}
        >
          <History className="w-4 h-4" />
          ประวัติโปรโมชัน (History)
          <span className="rounded-full bg-sb-panel2 text-sb-mute px-2 py-0.5 text-xs">
            {historyCount}
          </span>
        </button>
      </div>
    </>
  );
}
