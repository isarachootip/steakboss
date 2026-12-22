"use client";

import Link from "next/link";
import { CheckCircle2, Loader2, MapPin, QrCode, ShoppingBag } from "lucide-react";
import { getMissingLiveOrderFields, type LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveCreatedOrder, LiveQuoteSnapshot } from "@/hooks/jessy-live-tools";
import { formatBaht } from "@/lib/format";
import { DeliverySlaNotice } from "@/components/store/DeliverySlaNotice";
import type { LiveCatalogItem, LiveSavedAddress } from "@/schemas/live-voice.schema";

export function VoiceOrderSummaryCard(props: {
  orderState: LiveVoiceOrderState;
  quote: LiveQuoteSnapshot | null;
  catalog: LiveCatalogItem[];
  savedAddress: LiveSavedAddress | null;
  createdOrder: LiveCreatedOrder | null;
  isSubmitting: boolean;
  onUseSavedAddress: () => void;
  onConfirmManual: () => void;
}) {
  const nameMap = new Map(props.catalog.map((c) => [c.id, c.name]));
  const missing = getMissingLiveOrderFields(props.orderState);
  const canConfirm = missing.length === 0 && !props.createdOrder;

  if (props.createdOrder) {
    const isApproval = props.createdOrder.status === "PENDING_APPROVAL";
    return (
      <section
        key={props.createdOrder.orderNo}
        className="sb-panel p-5 space-y-4 border border-emerald-400/60 bg-emerald-950/40 sb-order-success-card"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-emerald-300 font-bold">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-85" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
            </span>
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>เปิดออเดอร์ {props.createdOrder.orderNo} สำเร็จแล้ว!</span>
          </div>
          {!isApproval && (
            <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-xs font-bold animate-pulse">
              พร้อมชำระเงิน
            </span>
          )}
        </div>
        <p className="text-sm text-sb-mute">
          {isApproval
            ? "สินค้าบางรายการต้องรอสั่งผลิต แอดมินกำลังอนุมัติและจะส่ง QR พร้อมเพย์ให้ในแชท LINE ค่ะ"
            : `ยอดชำระสุทธิ ${formatBaht(props.createdOrder.totalBaht)} — กดเปิด QR พร้อมเพย์ด้านล่าง หรือสแกนจากการ์ดในแชท LINE ได้เลยค่ะ`}
        </p>
        {!isApproval && (
          <DeliverySlaNotice
            deliveryMethod={props.orderState.deliveryMethod ?? "COLD_CHAIN"}
            compact
          />
        )}
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/orders/${encodeURIComponent(props.createdOrder.orderNo)}/pay`}
            className="sb-btn sb-qr-cta-flash px-4 py-2.5 text-sm font-bold"
          >
            <QrCode className="w-4 h-4" />
            <span>เปิดหน้า QR พร้อมเพย์ / แนบสลิป</span>
          </Link>
          <Link
            href={`/track?orderNo=${encodeURIComponent(props.createdOrder.orderNo)}`}
            className="px-4 py-2.5 rounded-full bg-sb-panel2 hover:bg-sb-line text-sm font-semibold"
          >
            ติดตามสถานะ
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="sb-panel p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-bold text-base inline-flex items-center gap-2">
          <ShoppingBag className="w-4 h-4 text-sb-pink" />
          <span>ตะกร้าสั่งซื้อแบบ Real-time</span>
        </h3>
        {props.quote && (
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sb-panel2 text-sb-pink2">
            {props.quote.pricingTier === "WHOLESALE"
              ? "เรทราคาส่ง"
              : props.quote.pricingTier === "BULK"
                ? "เรทราคายกลัง"
                : "ราคาปลีก"}
          </span>
        )}
      </div>

      {props.orderState.items.length === 0 ? (
        <p className="text-sm text-sb-mute py-4 text-center border border-dashed border-sb-line rounded-xl">
          ยังไม่มีสินค้าในตะกร้า — พูดชื่อเมนูและจำนวนให้น้อง Jessy จดได้เลยค่ะ
        </p>
      ) : (
        <div className="space-y-2 text-sm">
          {(props.quote?.lines ?? []).map((line) => (
            <div key={line.productId} className="flex items-center justify-between gap-2">
              <span className="text-sb-ink truncate">
                {nameMap.get(line.productId) || line.productId} ×{line.quantity}
              </span>
              <span className="font-semibold shrink-0">{formatBaht(line.lineTotalBaht)}</span>
            </div>
          ))}
          {props.quote && (
            <div className="border-t border-sb-line pt-2.5 space-y-1 text-xs sm:text-sm">
              <div className="flex justify-between text-sb-mute">
                <span>ค่าสินค้า</span>
                <span>{formatBaht(props.quote.subtotalBaht)}</span>
              </div>
              {props.quote.discountBaht > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>ส่วนลด</span>
                  <span>-{formatBaht(props.quote.discountBaht)}</span>
                </div>
              )}
              <div className="flex justify-between text-sb-mute">
                <span>ค่าจัดส่งรถเย็น</span>
                <span>
                  {props.quote.shippingBaht === null
                    ? "รอรหัสไปรษณีย์"
                    : props.quote.shippingBaht === 0
                      ? "ฟรี"
                      : formatBaht(props.quote.shippingBaht)}
                </span>
              </div>
              {props.quote.totalBaht !== null && (
                <div className="flex justify-between font-bold text-base pt-1 text-sb-ink">
                  <span>ยอดชำระสุทธิ</span>
                  <span className="text-sb-orange">{formatBaht(props.quote.totalBaht)}</span>
                </div>
              )}
              {props.quote.packsToWholesale > 0 && (
                <p className="text-[11px] text-sb-mute pt-1">
                  เพิ่มอีก {props.quote.packsToWholesale} แพ็ค รับเรทราคาส่งอัตโนมัติค่ะ
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="border-t border-sb-line pt-3 space-y-1.5 text-xs text-sb-mute">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-sb-ink">ข้อมูลจัดส่ง</span>
          {props.savedAddress && !props.orderState.addressText && (
            <button
              type="button"
              onClick={props.onUseSavedAddress}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-ink font-semibold"
            >
              <MapPin className="w-3.5 h-3.5 text-sb-pink" />
              <span>ใช้ที่อยู่เดิม</span>
            </button>
          )}
        </div>
        <p>
          วิธีรับ:{" "}
          {props.orderState.deliveryMethod === "FACTORY_PICKUP"
            ? "รับเองหน้าร้าน (ซ.รามอินทรา 57 แยก 8)"
            : props.orderState.deliveryMethod === "COLD_CHAIN"
              ? "จัดส่งรถเย็น -18°C"
              : "ยังไม่ระบุ"}
        </p>
        {props.orderState.customerName && (
          <p>
            ผู้รับ: {props.orderState.customerName}{" "}
            {props.orderState.customerPhone ? `(${props.orderState.customerPhone})` : ""}
          </p>
        )}
        {props.orderState.addressText && (
          <p>
            ที่อยู่: {props.orderState.addressText} {props.orderState.postalCode}
          </p>
        )}
        <DeliverySlaNotice
          deliveryMethod={props.orderState.deliveryMethod ?? "COLD_CHAIN"}
          compact
        />
      </div>

      {canConfirm && (
        <button
          type="button"
          onClick={props.onConfirmManual}
          disabled={props.isSubmitting}
          className={`w-full sb-btn justify-center py-3 text-sm font-bold disabled:opacity-80 ${props.isSubmitting ? "sb-order-submitting-card" : ""}`}
        >
          {props.isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{props.isSubmitting ? "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่..." : "ยืนยันสั่งซื้อและรับ QR พร้อมเพย์"}</span>
        </button>
      )}
    </section>
  );
}
