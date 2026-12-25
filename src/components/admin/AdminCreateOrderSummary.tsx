"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { formatBaht } from "@/lib/format";

export interface AdminOrderQuotePreview {
  subtotalBaht: number;
  tierSavingsBaht: number;
  discountBaht: number;
  couponApplied: string | null;
  couponError?: string;
  shippingBaht: number | null;
  totalBaht: number | null;
}

export interface AdminCreatedOrderResult {
  orderNo: string;
  totalBaht: number;
  orderStatus?: string;
  slipStatus?: string | null;
  slipReason?: string | null;
  payPath: string;
  shareMessage: string;
}

export function AdminOrderQuoteBox({ quote }: { quote: AdminOrderQuotePreview }) {
  return (
    <div className="rounded-xl bg-sb-panel2 border border-sb-line p-3 text-xs space-y-1">
      <div className="flex justify-between">
        <span className="text-sb-mute">ยอดสินค้า</span>
        <span>{formatBaht(quote.subtotalBaht)}</span>
      </div>
      {quote.tierSavingsBaht > 0 && (
        <div className="flex justify-between text-sb-ok">
          <span>ประหยัดจากโปรโมชัน/ราคาส่ง/ส่วนลด 10%</span>
          <span>-{formatBaht(quote.tierSavingsBaht)}</span>
        </div>
      )}
      {quote.discountBaht > 0 && (
        <div className="flex justify-between text-sb-ok">
          <span>ส่วนลดคูปอง ({quote.couponApplied})</span>
          <span>-{formatBaht(quote.discountBaht)}</span>
        </div>
      )}
      {quote.couponError && <p className="text-amber-300">{quote.couponError}</p>}
      <div className="flex justify-between">
        <span className="text-sb-mute">ค่าจัดส่ง</span>
        <span>
          {quote.shippingBaht === null
            ? "กรอกรหัสไปรษณีย์ 5 หลัก"
            : quote.shippingBaht === 0
              ? "ฟรี"
              : formatBaht(quote.shippingBaht)}
        </span>
      </div>
      <div className="flex justify-between font-display font-bold text-base pt-1 border-t border-sb-line">
        <span>ยอดสุทธิ</span>
        <span className="text-sb-pink2">
          {quote.totalBaht !== null ? formatBaht(quote.totalBaht) : "–"}
        </span>
      </div>
    </div>
  );
}

export function AdminOrderCreatedCard({
  created,
  onCreateAnother,
  onClose,
}: {
  created: AdminCreatedOrderResult;
  onCreateAnother: () => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copyMessage() {
    await navigator.clipboard.writeText(created.shareMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-sb-ok/40 bg-sb-ok/10 p-4 space-y-2.5">
        <p className="font-display font-bold text-lg text-sb-ok">
          สร้างออเดอร์ {created.orderNo} สำเร็จ · ยอดชำระ {formatBaht(created.totalBaht)}
        </p>
        {created.orderStatus === "PAID" && (
          <p className="text-xs font-semibold text-emerald-300">
            ตรวจสลิปอัตโนมัติผ่านและยืนยันชำระเงินเรียบร้อยแล้ว
          </p>
        )}
        {created.orderStatus === "SLIP_SUBMITTED" && (
          <p className="text-xs font-semibold text-amber-300">
            แนบสลิปแล้ว · รอแอดมินกดยืนยันในรายการคำสั่งซื้อ
            {created.slipReason ? ` (${created.slipReason})` : ""}
          </p>
        )}
        <textarea readOnly rows={4} value={created.shareMessage} className="sb-input text-xs" />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={copyMessage} className="sb-btn min-h-[38px] text-xs">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? "คัดลอกแล้ว" : "คัดลอกข้อความ & ลิงก์จ่ายเงิน"}
          </button>
          <a
            href={created.payPath}
            target="_blank"
            rel="noreferrer"
            className="sb-btn-ghost min-h-[38px] text-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" /> เปิดหน้า QR ชำระเงิน
          </a>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCreateAnother} className="sb-btn-ghost min-h-[40px] text-xs">
          คีย์ออเดอร์ถัดไป
        </button>
        <button type="button" onClick={onClose} className="sb-btn min-h-[40px] text-xs">
          เสร็จสิ้น
        </button>
      </div>
    </div>
  );
}
