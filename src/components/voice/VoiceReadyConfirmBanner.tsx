"use client";

import { CheckCircle2, ChevronDown, ChevronUp, Loader2, QrCode } from "lucide-react";
import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveQuoteSnapshot } from "@/hooks/jessy-live-tools";
import { formatBaht } from "@/lib/format";

interface VoiceReadyConfirmBannerProps {
  orderState: LiveVoiceOrderState;
  quote: LiveQuoteSnapshot | null;
  isSubmitting: boolean;
  compact?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
  onConfirmManual: () => void;
}

export function VoiceReadyConfirmBanner(props: VoiceReadyConfirmBannerProps) {
  const { orderState, quote, isSubmitting, compact = false, expanded, onToggleExpand, onConfirmManual } = props;
  const totalPacks = orderState.items.reduce((sum, item) => sum + item.quantity, 0);
  const netTotal = quote ? (quote.totalBaht ?? quote.subtotalBaht) : null;
  const deliveryLabel =
    orderState.deliveryMethod === "FACTORY_PICKUP" ? "รับเองหน้าร้าน" : "ส่งรถเย็น";

  return (
    <div
      className={
        compact
          ? "px-3 py-2.5 bg-amber-950/55 border-b border-sb-gold/60 space-y-2"
          : "rounded-xl p-3.5 bg-amber-950/55 border border-sb-gold/70 space-y-2.5"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 font-bold text-sb-gold2 text-xs">
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            <span>ข้อมูลครบพร้อมเปิดออเดอร์</span>
          </p>
          <p className="text-[11px] text-sb-ink/90 truncate">
            {totalPacks} แพ็ค · {deliveryLabel}
            {netTotal !== null ? ` · ยอดสุทธิ ${formatBaht(netTotal)}` : ""}
          </p>
        </div>

        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            className="shrink-0 inline-flex items-center gap-0.5 text-[11px] text-sb-pink2 font-semibold px-2 py-1 rounded-full bg-sb-panel/70 hover:bg-sb-panel"
          >
            <span>{expanded ? "ซ่อน" : "ดูรายการ"}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={onConfirmManual}
        disabled={isSubmitting}
        className={`w-full sb-btn justify-center font-bold disabled:opacity-75 ${
          compact ? "py-2 text-xs" : "py-2.5 text-sm"
        } ${isSubmitting ? "sb-order-submitting-card" : ""}`}
      >
        {isSubmitting ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <CheckCircle2 className="w-4 h-4" />
        )}
        <span>
          {isSubmitting
            ? "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่..."
            : "ยืนยันสั่งซื้อ & รับ QR พร้อมเพย์"}
        </span>
      </button>
    </div>
  );
}
