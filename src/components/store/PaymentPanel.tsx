"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, Copy, XCircle } from "lucide-react";
import { formatBaht, STATUS_BADGE_STYLE } from "@/lib/format";
import { canCustomerCancelOrder, ORDER_STATUS_LABELS, isOrderStatus } from "@/domain/order";
import type { PaymentAccountInfo } from "@/domain/payment-account";
import { BackorderNotice } from "./BackorderNotice";
import { CUSTOMER_CANCEL_REASONS, CancelOrderModal } from "./CancelOrderModal";
import { DeliverySlaNotice } from "./DeliverySlaNotice";
import { PaymentAccountDisplayBox } from "./PaymentAccountDisplayBox";
import { SlipUploadForm } from "./SlipUploadForm";

interface PaymentOrderProps {
  orderNo: string;
  initialStatus: string;
  customerName: string;
  deliveryMethod?: string;
  paymentMethod: string;
  totalBaht: number;
  promptpayId: string;
  promptpayName: string;
  paymentAccount?: PaymentAccountInfo;
  qrDataUrl: string | null;
  hasLineLinked?: boolean;
  lineLoginEnabled?: boolean;
  lineOaUrl?: string;
  isOrderOwner?: boolean;
  items: Array<{ productName: string; quantity: number; lineTotalBaht: number }>;
}

export function PaymentPanel(props: PaymentOrderProps) {
  const [status, setStatus] = useState(props.initialStatus);
  const [cancelOpen, setCancelOpen] = useState(false);
  const label = isOrderStatus(status) ? ORDER_STATUS_LABELS[status] : status;
  const isPaidOrCod = ["PAID", "CONFIRMED", "PACKING", "SHIPPED", "DELIVERED"].includes(status);
  const hidePrice = status === "PENDING_APPROVAL";
  const canCancel = canCustomerCancelOrder(status);
  const canShowPaymentBox =
    props.paymentMethod === "PROMPTPAY" &&
    (status === "PENDING_PAYMENT" || status === "SLIP_SUBMITTED");

  async function handleConfirmCancel(payload: { reason: string; phoneLast4?: string }) {
    const res = await fetch(`/api/store/orders/${encodeURIComponent(props.orderNo)}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) throw new Error(data.error || "ยกเลิกคำสั่งซื้อไม่สำเร็จ");
    setStatus("CANCELLED");
    setCancelOpen(false);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="sb-panel text-center space-y-3">
        <span className={`inline-block px-3.5 py-1 rounded-full text-xs font-bold ${STATUS_BADGE_STYLE[status] ?? ""}`}>
          {label}
        </span>
        <h1 className="font-display font-extrabold text-3xl">
          ขอบคุณ คุณ{props.customerName}
        </h1>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="font-display font-extrabold text-2xl sm:text-3xl text-sb-pink2 tracking-wider break-all">
            {props.orderNo}
          </span>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(props.orderNo)}
            className="sb-btn-dark px-3 min-h-[34px] text-xs"
          >
            <Copy className="w-3.5 h-3.5" /> คัดลอก
          </button>
        </div>
        <p className="text-sb-mute">
          {hidePrice ? (
            <>
              ยอดชำระ <b className="text-fuchsia-300 text-base">รอสรุปราคาจากโรงงาน</b> ·{" "}
              {props.paymentMethod === "COD" ? "เก็บเงินปลายทาง" : "โอนผ่านพร้อมเพย์"}
            </>
          ) : (
            <>
              ยอดชำระ <b className="text-sb-ink text-lg">{formatBaht(props.totalBaht)}</b> ·{" "}
              {props.paymentMethod === "COD" ? "เก็บเงินปลายทาง" : "โอนผ่านพร้อมเพย์"}
            </>
          )}
        </p>
      </div>

      {status !== "PENDING_APPROVAL" && status !== "CANCELLED" && status !== "DELIVERED" && (
        <DeliverySlaNotice deliveryMethod={props.deliveryMethod} />
      )}

      {status === "PENDING_APPROVAL" && (
        <BackorderNotice
          mode="payment"
          orderNo={props.orderNo}
          hasLineLinked={props.hasLineLinked}
          lineLoginEnabled={props.lineLoginEnabled}
          lineOaUrl={props.lineOaUrl}
        />
      )}

      {status === "CANCELLED" && (
        <div className="sb-panel bg-neutral-900 border-neutral-700 text-sm text-sb-mute">
          คำสั่งซื้อนี้ถูกยกเลิกแล้ว หากมีข้อสงสัยสามารถติดต่อแอดมินผ่านบอสบอทหรือ LINE OA ได้เลยครับ
        </div>
      )}

      {canShowPaymentBox && (
        <div className="space-y-4">
          <div className="sb-panel bg-amber-950/30 border-amber-700/50 flex items-center gap-3">
            <Clock className="w-6 h-6 text-amber-300 shrink-0" />
            <div className="text-sm">
              <p className="font-bold text-amber-200">
                {status === "SLIP_SUBMITTED"
                  ? "ได้รับสลิปแล้ว — อยู่ระหว่างตรวจสอบสลิป"
                  : "รอชำระเงิน — คำสั่งซื้อนี้ยังไม่ได้รับการยืนยัน"}
              </p>
              <p className="text-sb-mute">
                {status === "SLIP_SUBMITTED"
                  ? "ระบบจะยืนยันคำสั่งซื้อและตัดสต็อกให้ทันทีที่ตรวจสอบสลิปผ่านครับ"
                  : "กรุณาสแกน QR พร้อมเพย์ด้านล่าง และแนบสลิป (หรือส่งสลิปในแชท LINE) เพื่อตรวจสอบก่อนยืนยันออเดอร์"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <PaymentAccountDisplayBox
              totalBaht={props.totalBaht}
              promptpayId={props.promptpayId}
              promptpayName={props.promptpayName}
              paymentAccount={props.paymentAccount}
              qrDataUrl={props.qrDataUrl}
            />
            <SlipUploadForm orderNo={props.orderNo} onStatusChange={setStatus} />
          </div>
        </div>
      )}

      {isPaidOrCod && (
        <div className="sb-panel bg-emerald-950/40 border-emerald-700/50 flex items-center gap-3">
          <CheckCircle2 className="w-7 h-7 text-sb-ok shrink-0" />
          <div className="text-sm">
            <p className="font-bold text-sb-ok">รับคำสั่งซื้อเรียบร้อยแล้ว!</p>
            <p className="text-sb-mute">
              ทีมงานศูนย์จัดส่งทั่วประเทศ (DC-HUB) ภายใต้ Brand SteakBoss จะจัดแพ็คและแจ้งเลขพัสดุรถเย็นให้คุณทันทีที่ส่งออก
            </p>
          </div>
        </div>
      )}

      <div className="sb-panel space-y-2">
        <p className="font-display font-bold">รายการสินค้าในคำสั่งซื้อ</p>
        {props.items.map((i, idx) => (
          <div key={idx} className="flex justify-between text-sm">
            <span>{i.productName} × {i.quantity}</span>
            <span className={hidePrice ? "text-xs text-fuchsia-300" : ""}>
              {hidePrice ? "รอสรุปราคา" : formatBaht(i.lineTotalBaht)}
            </span>
          </div>
        ))}
        <div className="pt-3 flex flex-wrap gap-3">
          <Link href={`/track?orderNo=${props.orderNo}`} className="sb-btn">
            ติดตามสถานะพัสดุ
          </Link>
          <Link href="/" className="sb-btn-ghost">
            กลับหน้าร้าน
          </Link>
          {canCancel && (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full border border-red-500/50 bg-red-950/25 text-red-300 hover:bg-red-900/40 font-display font-semibold text-sm transition"
            >
              <XCircle className="w-4 h-4" /> ยกเลิกคำสั่งซื้อ
            </button>
          )}
        </div>
      </div>

      {cancelOpen && (
        <CancelOrderModal
          orderNo={props.orderNo}
          presetReasons={CUSTOMER_CANCEL_REASONS}
          requirePhoneLast4={!props.isOrderOwner}
          onClose={() => setCancelOpen(false)}
          onConfirm={handleConfirmCancel}
        />
      )}
    </div>
  );
}
