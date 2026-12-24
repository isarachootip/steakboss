"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MapPin,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import type { VoiceOrderProgressState } from "@/domain/jessy-live-confirmation";
import {
  getMissingLiveOrderFields,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import type { LiveCreatedOrder, LiveQuoteSnapshot } from "@/hooks/jessy-live-tools";
import { formatBaht } from "@/lib/format";
import { VoiceOrderStatusCard } from "@/components/voice/VoiceOrderStatusCard";
import { VoiceReadyConfirmBanner } from "@/components/voice/VoiceReadyConfirmBanner";
import type { LiveCatalogItem, LiveDeliveryArgs, LiveSavedAddress } from "@/schemas/live-voice.schema";

export function AssistantVoiceCartBar(props: {
  orderState: LiveVoiceOrderState;
  quote: LiveQuoteSnapshot | null;
  catalog: LiveCatalogItem[];
  savedAddress: LiveSavedAddress | null;
  createdOrder: LiveCreatedOrder | null;
  orderProgress: VoiceOrderProgressState;
  isSubmitting: boolean;
  onUseSavedAddress: () => void;
  onConfirmManual: () => void;
  onSubmitMissingInfo: (patch: LiveDeliveryArgs) => Promise<void>;
  onTransferToMainCart: () => void;
  onNavigateAway: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const nameMap = new Map(props.catalog.map((c) => [c.id, c.name]));
  const totalPacks = props.orderState.items.reduce((sum, item) => sum + item.quantity, 0);
  const missing = getMissingLiveOrderFields(props.orderState);
  const canConfirm = missing.length === 0 && !props.createdOrder;

  if (props.createdOrder || props.orderProgress.phase !== "IDLE" || props.isSubmitting) {
    const effectiveProgress: VoiceOrderProgressState =
      props.isSubmitting && props.orderProgress.phase === "IDLE"
        ? { phase: "CREATING_ORDER", missingFields: [], errorMessage: null }
        : props.orderProgress;
    return (
      <VoiceOrderStatusCard
        compact
        orderProgress={effectiveProgress}
        createdOrder={props.createdOrder}
        orderState={props.orderState}
        quote={props.quote}
        catalog={props.catalog}
        onRetryOrder={props.onConfirmManual}
        onSubmitMissingInfo={props.onSubmitMissingInfo}
        onNavigateAway={props.onNavigateAway}
      />
    );
  }

  return (
    <div className="mx-3 mt-2.5 rounded-xl bg-sb-panel2/80 border border-sb-line overflow-hidden text-xs">
      {canConfirm ? (
        <VoiceReadyConfirmBanner
          compact
          orderState={props.orderState}
          quote={props.quote}
          isSubmitting={props.isSubmitting}
          expanded={expanded}
          onToggleExpand={() => setExpanded((v) => !v)}
          onConfirmManual={props.onConfirmManual}
        />
      ) : (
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
      )}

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
                  <span>ยืนยันรับ QR</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
