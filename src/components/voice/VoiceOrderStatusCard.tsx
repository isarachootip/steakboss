"use client";

import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, QrCode, RotateCcw } from "lucide-react";
import type { VoiceOrderProgressState } from "@/domain/jessy-live-confirmation";
import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveCreatedOrder, LiveQuoteSnapshot } from "@/hooks/jessy-live-tools";
import { formatBaht } from "@/lib/format";
import { DeliverySlaNotice } from "@/components/store/DeliverySlaNotice";
import type { LiveCatalogItem, LiveDeliveryArgs } from "@/schemas/live-voice.schema";
import { VoiceOrderMissingInfoForm } from "./VoiceOrderMissingInfoForm";

interface VoiceOrderStatusCardProps {
  orderProgress: VoiceOrderProgressState;
  createdOrder: LiveCreatedOrder | null;
  orderState: LiveVoiceOrderState;
  quote: LiveQuoteSnapshot | null;
  catalog: LiveCatalogItem[];
  compact?: boolean;
  onRetryOrder: () => void;
  onSubmitMissingInfo: (patch: LiveDeliveryArgs) => Promise<void>;
  onNavigateAway?: () => void;
}

const PROGRESS_STEPS = [
  { key: "CREATING_ORDER", label: "สร้างออเดอร์" },
  { key: "PREPARING_QR", label: "เตรียม QR" },
  { key: "CREATED", label: "สำเร็จ" },
] as const;

export function VoiceOrderStatusCard(props: VoiceOrderStatusCardProps) {
  const { orderProgress, createdOrder, orderState, quote, catalog, compact = false } = props;
  const nameMap = new Map(catalog.map((c) => [c.id, c.name]));
  const totalPacks = orderState.items.reduce((sum, item) => sum + item.quantity, 0);
  const netTotal = quote ? (quote.totalBaht ?? quote.subtotalBaht) : null;
  const padClass = compact ? "mx-3 mt-2.5 p-3 rounded-xl text-xs" : "sb-panel p-5 text-sm";

  if (createdOrder) {
    const isApproval = createdOrder.status === "PENDING_APPROVAL";
    return (
      <section
        key={createdOrder.orderNo}
        className={`${padClass} border border-emerald-400/60 bg-emerald-950/80 space-y-2.5 sb-order-success-card`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-emerald-300 font-bold min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-85" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
            </span>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">เปิดออเดอร์ {createdOrder.orderNo} สำเร็จ!</span>
          </div>
          {!isApproval && (
            <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-[10px] font-bold animate-pulse">
              พร้อมชำระเงิน
            </span>
          )}
        </div>

        <p className={compact ? "text-[11px] text-sb-mute" : "text-sm text-sb-mute"}>
          {isApproval
            ? "สินค้าบางรายการต้องรอสั่งผลิต แอดมินกำลังอนุมัติและจะส่ง QR พร้อมเพย์ให้ในแชท LINE ค่ะ"
            : `ยอดชำระสุทธิ ${formatBaht(createdOrder.totalBaht)} — กดเปิด QR พร้อมเพย์ด้านล่างได้เลยค่ะ`}
        </p>

        {!compact && !isApproval && (
          <DeliverySlaNotice deliveryMethod={orderState.deliveryMethod ?? "COLD_CHAIN"} compact />
        )}

        <div className="flex flex-wrap gap-1.5">
          <Link
            href={`/orders/${encodeURIComponent(createdOrder.orderNo)}/pay`}
            onClick={props.onNavigateAway}
            className={`sb-btn sb-qr-cta-flash font-bold ${compact ? "px-3.5 py-1.5 text-xs" : "px-4 py-2.5 text-sm"}`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{compact ? "เปิด QR พร้อมเพย์" : "เปิดหน้า QR พร้อมเพย์ / แนบสลิป"}</span>
          </Link>
          <Link
            href={`/track?orderNo=${encodeURIComponent(createdOrder.orderNo)}`}
            onClick={props.onNavigateAway}
            className={`rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-ink font-semibold ${compact ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm"}`}
          >
            ติดตามสถานะ
          </Link>
        </div>
      </section>
    );
  }

  if (orderProgress.phase === "CREATING_ORDER" || orderProgress.phase === "PREPARING_QR") {
    const activeIdx = orderProgress.phase === "PREPARING_QR" ? 1 : 0;
    return (
      <section
        role="status"
        aria-live="polite"
        className={`${padClass} bg-amber-950/60 border border-sb-gold/70 space-y-2.5 sb-order-submitting-card`}
      >
        <div className="flex items-center gap-2 text-sb-gold2 font-bold">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่...</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {PROGRESS_STEPS.map((step, idx) => {
            const done = idx < activeIdx;
            const current = idx === activeIdx;
            return (
              <div
                key={step.key}
                className={`px-2 py-1.5 rounded-lg border flex items-center justify-center gap-1 text-[11px] font-semibold ${
                  done
                    ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-300"
                    : current
                      ? "bg-sb-gold/15 border-sb-gold/70 text-sb-gold2"
                      : "bg-sb-panel2/60 border-sb-line/60 text-sb-mute"
                }`}
              >
                {done ? (
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                ) : current ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-sb-mute/50 shrink-0" />
                )}
                <span className="truncate">{step.label}</span>
              </div>
            );
          })}
        </div>

        {totalPacks > 0 && (
          <div className="rounded-lg bg-sb-panel/70 border border-sb-line/70 px-2.5 py-2 space-y-1 text-[11px]">
            {orderState.items.slice(0, 3).map((item) => (
              <div key={item.productId} className="flex items-center justify-between gap-2 text-sb-ink">
                <span className="truncate">{nameMap.get(item.productId) || item.productId}</span>
                <span className="shrink-0 font-semibold">×{item.quantity}</span>
              </div>
            ))}
            {orderState.items.length > 3 && (
              <p className="text-sb-mute">และอีก {orderState.items.length - 3} รายการ</p>
            )}
            <div className="border-t border-sb-line/60 pt-1 flex items-center justify-between font-bold">
              <span className="text-sb-mute">รวม {totalPacks} แพ็ค</span>
              {netTotal !== null && <span className="text-sb-orange">{formatBaht(netTotal)}</span>}
            </div>
          </div>
        )}
      </section>
    );
  }

  if (orderProgress.phase === "NEEDS_INFO") {
    return (
      <section className={`${padClass} bg-amber-950/55 border border-amber-400/60 space-y-2`}>
        <div className="flex items-center gap-1.5 text-amber-200 font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>ขอข้อมูลเพิ่มอีกนิดเพื่อเปิดออเดอร์ค่ะ</span>
        </div>
        {orderProgress.errorMessage && (
          <p className="text-[11px] text-amber-100/80">{orderProgress.errorMessage}</p>
        )}
        <VoiceOrderMissingInfoForm
          orderState={orderState}
          missingFields={orderProgress.missingFields}
          onSubmit={props.onSubmitMissingInfo}
        />
      </section>
    );
  }

  if (orderProgress.phase === "ERROR") {
    return (
      <section className={`${padClass} bg-rose-950/60 border border-rose-400/60 space-y-2`}>
        <div className="flex items-center gap-1.5 text-rose-200 font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>สร้างออเดอร์ยังไม่สำเร็จ</span>
        </div>
        <p className="text-[11px] text-rose-100/85 leading-relaxed">
          {orderProgress.errorMessage || "การเชื่อมต่อขัดข้องชั่วคราว ตะกร้าสินค้ายังอยู่ครบค่ะ"}
        </p>
        <button
          type="button"
          onClick={props.onRetryOrder}
          className="sb-btn px-3.5 py-1.5 text-xs font-bold"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>ลองสร้างออเดอร์อีกครั้ง</span>
        </button>
      </section>
    );
  }

  return null;
}
