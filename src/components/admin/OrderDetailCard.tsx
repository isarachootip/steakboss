"use client";

import Link from "next/link";
import { Printer, XCircle } from "lucide-react";
import { formatBaht, formatDateTimeTH, STATUS_BADGE_STYLE } from "@/lib/format";
import {
  canAdminCancelOrder,
  canTransitionOrder,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type OrderStatus,
} from "@/domain/order";
import { OrderPaymentColumn, type OrderPaymentRow } from "./OrderPaymentColumn";

export interface AdminOrderRow {
  orderNo: string;
  status: OrderStatus;
  channel: string;
  customerName: string;
  customerPhone: string;
  addressText: string;
  postalCode: string;
  deliveryMethod: string;
  paymentMethod: string;
  totalBaht: number;
  carrier: string;
  trackingNo: string;
  codSettled: boolean;
  note: string;
  createdAt: string;
  items: Array<{ productName: string; quantity: number; lineTotalBaht: number }>;
  payments: OrderPaymentRow[];
  autoPurchaseOrder?: { id: string; poNo: string; status: string } | null;
  dc?: { id: string; code: string; name: string } | null;
  attributedAgent?: { id: string; agentCode: string } | null;
}

const SLIP_GATED_STATUSES: readonly OrderStatus[] = ["PAID", "CONFIRMED", "PACKING", "SHIPPED", "DELIVERED"];
const PACKER_STATUSES: readonly OrderStatus[] = ["PACKING", "SHIPPED", "DELIVERED"];

export function OrderDetailCard({
  order: o,
  userRole,
  onSave,
  onReviewSlip,
  onUploadSlip,
  onRequestCancel,
}: {
  order: AdminOrderRow;
  userRole: string;
  onSave: (orderNo: string, formEl: HTMLFormElement) => Promise<void>;
  onReviewSlip: (orderNo: string, paymentId: string, decision: "APPROVE" | "REJECT") => Promise<void>;
  onUploadSlip: (orderNo: string, slipBase64: string) => Promise<void>;
  onRequestCancel: (orderNo: string) => void;
}) {
  const hasVerifiedSlip = o.payments.some((p) => p.status === "VERIFIED");
  const requiresSlipBeforeConfirm = o.paymentMethod === "PROMPTPAY" && !hasVerifiedSlip;
  const canCancel = canAdminCancelOrder(o.status, userRole);

  return (
    <details className="sb-panel">
      <summary className="cursor-pointer list-none flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display font-bold text-lg text-sb-pink2">{o.orderNo}</span>
            {o.dc && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 font-semibold">
                {o.dc.code}
              </span>
            )}
            {o.attributedAgent && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold">
                {o.attributedAgent.agentCode}
              </span>
            )}
            <span className="text-xs text-sb-mute">
              {formatDateTimeTH(o.createdAt)} · {o.channel}
            </span>
          </div>
          <p className="text-sm">
            {o.customerName} ({o.customerPhone})
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-display font-bold text-lg">{formatBaht(o.totalBaht)}</span>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${STATUS_BADGE_STYLE[o.status] ?? ""}`}>
            {ORDER_STATUS_LABELS[o.status]}
          </span>
        </div>
      </summary>

      <div className="mt-4 pt-4 border-t border-sb-line grid grid-cols-1 lg:grid-cols-3 gap-5 text-sm">
        <div className="space-y-2">
          <p className="font-display font-bold">สินค้า & ที่อยู่จัดส่ง</p>
          {o.items.map((it, idx) => (
            <div key={idx} className="flex justify-between text-sb-mute">
              <span>{it.productName} × {it.quantity}</span>
              <span>{formatBaht(it.lineTotalBaht)}</span>
            </div>
          ))}
          <p className="text-xs text-sb-mute pt-2">
            {o.deliveryMethod === "FACTORY_PICKUP"
              ? "รับเองที่หน้าร้าน (208 ซอยรามอินทรา 57 แยก 8 ท่าแร้ง บางเขน กทม.)"
              : `${o.addressText} ${o.postalCode}`}
          </p>
          {o.note && <p className="text-xs bg-sb-panel2 rounded-lg p-2">หมายเหตุ: {o.note}</p>}
          {o.autoPurchaseOrder && (
            <Link
              href={`/admin/purchase-orders/${o.autoPurchaseOrder.id}`}
              className="block rounded-lg border border-fuchsia-600/50 bg-fuchsia-950/30 px-2.5 py-1.5 text-xs text-fuchsia-200 hover:border-fuchsia-400"
            >
              Auto-PO: <b className="font-mono">{o.autoPurchaseOrder.poNo}</b> ({o.autoPurchaseOrder.status}) → เปิดดูเพื่ออนุมัติ/รับของ
            </Link>
          )}
          <Link href={`/admin/orders/${o.orderNo}/print`} target="_blank" className="sb-btn-dark text-xs mt-2">
            <Printer className="w-3.5 h-3.5" /> พิมพ์ใบปะหน้า & ใบจัดสินค้า
          </Link>
        </div>

        <OrderPaymentColumn
          orderNo={o.orderNo}
          orderStatus={o.status}
          paymentMethod={o.paymentMethod}
          payments={o.payments}
          userRole={userRole}
          onReviewSlip={onReviewSlip}
          onUploadSlip={onUploadSlip}
        />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave(o.orderNo, e.currentTarget);
          }}
          className="space-y-2.5"
        >
          <label className="block text-xs font-semibold">
            สถานะคำสั่งซื้อ
            <select
              key={`${o.orderNo}-${o.status}`}
              name="status"
              defaultValue={o.status}
              className="sb-input min-h-[38px] text-xs mt-1"
            >
              {ORDER_STATUSES.map((s) => {
                const blockedByTransition = !canTransitionOrder(o.status, s);
                const blockedForPacker =
                  userRole === "PACKER" && s !== o.status && !PACKER_STATUSES.includes(s);
                const blockedBySlip =
                  requiresSlipBeforeConfirm && s !== o.status && SLIP_GATED_STATUSES.includes(s);
                return (
                  <option
                    key={s}
                    value={s}
                    disabled={blockedByTransition || blockedForPacker || blockedBySlip}
                  >
                    {ORDER_STATUS_LABELS[s]}
                  </option>
                );
              })}
            </select>
            {requiresSlipBeforeConfirm && (
              <span className="block text-[11px] text-amber-300 mt-1 font-normal">
                ต้องมีสลิปแนบและกดอนุมัติสลิปก่อนยืนยันเป็นชำระเงินแล้ว
              </span>
            )}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input name="carrier" defaultValue={o.carrier} placeholder="ขนส่ง (เช่น Inter)" className="sb-input min-h-[38px] text-xs" />
            <input name="trackingNo" defaultValue={o.trackingNo} placeholder="เลขพัสดุ" className="sb-input min-h-[38px] text-xs" />
          </div>
          {o.paymentMethod === "COD" && userRole !== "PACKER" && (
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" name="codSettled" defaultChecked={o.codSettled} className="accent-sb-pink" />
              <span>ขนส่งโอนเงิน COD คืนร้านแล้ว</span>
            </label>
          )}
          <button type="submit" className="sb-btn min-h-[38px] w-full text-xs">
            บันทึกการเปลี่ยนแปลง
          </button>
          {canCancel && (
            <button
              type="button"
              onClick={() => onRequestCancel(o.orderNo)}
              className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-full border border-red-500/50 bg-red-950/25 text-red-300 hover:bg-red-900/40 text-xs font-display font-semibold transition"
            >
              <XCircle className="w-3.5 h-3.5" /> ยกเลิกออเดอร์
            </button>
          )}
        </form>
      </div>
    </details>
  );
}
