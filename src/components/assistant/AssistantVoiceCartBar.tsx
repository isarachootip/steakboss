"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  QrCode,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import {
  getMissingLiveOrderFields,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import type { LiveCreatedOrder, LiveQuoteSnapshot } from "@/hooks/jessy-live-tools";
import { formatBaht } from "@/lib/format";
import type { LiveCatalogItem, LiveSavedAddress } from "@/schemas/live-voice.schema";

export function AssistantVoiceCartBar(props: {
  orderState: LiveVoiceOrderState;
  quote: LiveQuoteSnapshot | null;
  catalog: LiveCatalogItem[];
  savedAddress: LiveSavedAddress | null;
  createdOrder: LiveCreatedOrder | null;
  isSubmitting: boolean;
  onUseSavedAddress: () => void;
  onConfirmManual: () => void;
  onTransferToMainCart: () => void;
  onNavigateAway: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const nameMap = new Map(props.catalog.map((c) => [c.id, c.name]));
  const totalPacks = props.orderState.items.reduce((sum, item) => sum + item.quantity, 0);
  const missing = getMissingLiveOrderFields(props.orderState);
  const canConfirm = missing.length === 0 && !props.createdOrder;

  if (props.createdOrder) {
    return (
      <div
        key={props.createdOrder.orderNo}
        className="mx-3 mt-2.5 p-3 rounded-xl bg-emerald-950/85 border border-emerald-400/60 space-y-2 text-xs sb-order-success-card"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-emerald-300 font-bold min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-85" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
            </span>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">เปิดออเดอร์ {props.createdOrder.orderNo} สำเร็จ!</span>
          </div>
          <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-[10px] font-bold animate-pulse">
            พร้อมชำระเงิน
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Link
            href={`/orders/${encodeURIComponent(props.createdOrder.orderNo)}/pay`}
            onClick={props.onNavigateAway}
            className="sb-btn sb-qr-cta-flash px-3.5 py-1.5 text-xs font-bold"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>เปิด QR พร้อมเพย์</span>
          </Link>
          <Link
            href={`/track?orderNo=${encodeURIComponent(props.createdOrder.orderNo)}`}
            onClick={props.onNavigateAway}
            className="px-3 py-1.5 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-ink text-xs font-semibold"
          >
            ติดตามสถานะ
          </Link>
        </div>
      </div>
    );
  }

  if (props.isSubmitting) {
    return (
      <div className="mx-3 mt-2.5 p-3 rounded-xl bg-amber-950/50 border border-sb-gold/60 space-y-1 text-xs sb-order-submitting-card">
        <div className="flex items-center gap-2 text-sb-gold2 font-bold">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่...</span>
        </div>
        <p className="text-[11px] text-sb-mute pl-6">
          กำลังบันทึกคำสั่งซื้อและเตรียมปุ่ม QR พร้อมเพย์ให้ค่ะ
        </p>
      </div>
    );
  }

  return (
    <div className="mx-3 mt-2.5 rounded-xl bg-sb-panel2/80 border border-sb-line overflow-hidden text-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-sb-panel2 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 font-semibold text-sb-ink truncate">
          <ShoppingBag className="w-3.5 h-3.5 text-sb-pink shrink-0" />
          {totalPacks > 0 ? (
            <span>
              ตะกร้าเสียง · {totalPacks} แพ็ค
              {props.quote ? ` (${formatBaht(props.quote.totalBaht ?? props.quote.subtotalBaht)})` : ""}
            </span>
          ) : (
            <span className="text-sb-mute font-normal">ตะกร้าเสียง (พูดสั่งเมนูได้เลยค่ะ)</span>
          )}
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] text-sb-pink2 shrink-0 font-semibold">
          <span>{expanded ? "ซ่อน" : "ดูรายการ"}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-1.5 border-t border-sb-line/70 space-y-2.5 max-h-48 overflow-y-auto">
          {totalPacks === 0 ? (
            <p className="text-sb-mute text-center py-2">ยังไม่มีสินค้าในตะกร้าเสียงค่ะ</p>
          ) : (
            <div className="space-y-1.5">
              {(props.quote?.lines ?? []).map((line) => (
                <div key={line.productId} className="flex items-center justify-between gap-2">
                  <span className="text-sb-ink truncate">
                    {nameMap.get(line.productId) || line.productId} ×{line.quantity}
                  </span>
                  <span className="font-semibold shrink-0">{formatBaht(line.lineTotalBaht)}</span>
                </div>
              ))}
              {props.quote && (
                <div className="border-t border-sb-line/70 pt-1.5 flex items-center justify-between font-bold text-sb-ink">
                  <span>
                    {props.quote.shippingBaht === null ? "ยอดสินค้า (รอค่าส่ง)" : "ยอดชำระสุทธิ"}
                  </span>
                  <span className="text-sb-orange">
                    {formatBaht(props.quote.totalBaht ?? props.quote.subtotalBaht)}
                  </span>
                </div>
              )}
            </div>
          )}

          {props.savedAddress && !props.orderState.addressText && (
            <button
              type="button"
              onClick={props.onUseSavedAddress}
              className="w-full py-1.5 px-2.5 rounded-lg bg-sb-panel hover:bg-sb-line/60 border border-sb-line text-sb-ink font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-sb-pink" />
              <span>ใช้ที่อยู่เดิม ({props.savedAddress.postalCode})</span>
            </button>
          )}

          {totalPacks > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={props.onTransferToMainCart}
                className="flex-1 py-1.5 px-2.5 rounded-full bg-sb-panel hover:bg-sb-line border border-sb-line text-sb-ink font-semibold inline-flex items-center justify-center gap-1"
              >
                <ShoppingCart className="w-3.5 h-3.5 text-sb-pink" />
                <span>ส่งเข้าตะกร้าหลัก</span>
              </button>
              {canConfirm && (
                <button
                  type="button"
                  onClick={props.onConfirmManual}
                  disabled={props.isSubmitting}
                  className="flex-1 sb-btn justify-center py-1.5 px-2.5 text-xs font-bold disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{props.isSubmitting ? "กำลังสร้าง..." : "ยืนยันรับ QR"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
