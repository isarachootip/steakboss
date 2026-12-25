"use client";

import { XCircle } from "lucide-react";
import { canCustomerCancelOrder } from "@/domain/order";
import { formatBaht, formatDateTimeTH, STATUS_BADGE_STYLE } from "@/lib/format";
import { DeliverySlaNotice } from "./DeliverySlaNotice";

export interface TrackedOrder {
  orderNo: string;
  status: string;
  statusLabel: string;
  customerName: string;
  deliveryMethod?: string;
  totalBaht: number;
  carrier: string;
  trackingNo: string;
  createdAt: string;
  items: Array<{ productName: string; quantity: number; lineTotalBaht: number }>;
  events: Array<{ status: string; note: string; createdAt: string }>;
}

const TIMELINE_STEPS = [
  { key: "CREATED", label: "รับคำสั่งซื้อ", match: ["PENDING_APPROVAL", "PENDING_PAYMENT", "SLIP_SUBMITTED", "CONFIRMED", "PAID", "PACKING", "SHIPPED", "DELIVERED"] },
  { key: "PAID", label: "ยืนยันชำระเงิน / ตัดสต็อกแล้ว", match: ["CONFIRMED", "PAID", "PACKING", "SHIPPED", "DELIVERED"] },
  { key: "PACKING", label: "แพ็คลงกล่องโฟมเจลเย็น", match: ["PACKING", "SHIPPED", "DELIVERED"] },
  { key: "SHIPPED", label: "ส่งออกรถเย็นแล้ว", match: ["SHIPPED", "DELIVERED"] },
  { key: "DELIVERED", label: "จัดส่งสำเร็จ", match: ["DELIVERED"] },
];

export function TrackingOrderResult({
  order,
  onOpenCancel,
}: {
  order: TrackedOrder;
  onOpenCancel: () => void;
}) {
  const canCancel = canCustomerCancelOrder(order.status);

  return (
    <div className="sb-panel space-y-6">
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div>
          <p className="font-display font-extrabold text-2xl text-sb-pink2">
            {order.orderNo}
          </p>
          <p className="text-sm text-sb-mute">
            คุณ{order.customerName} · สั่งเมื่อ {formatDateTimeTH(order.createdAt)} ·{" "}
            {order.status === "PENDING_APPROVAL" ? (
              <span className="text-fuchsia-300 font-semibold">รอสรุปราคาจากโรงงาน</span>
            ) : (
              <>ยอด {formatBaht(order.totalBaht)}</>
            )}
          </p>
        </div>
        <span className={`px-3.5 py-1 rounded-full text-xs font-bold ${STATUS_BADGE_STYLE[order.status] ?? ""}`}>
          {order.statusLabel}
        </span>
      </div>

      {order.trackingNo && (
        <div className="rounded-xl bg-sb-panel2 p-4 flex flex-wrap justify-between gap-2 text-sm">
          <span>
            ขนส่งรถเย็น: <b>{order.carrier || "รถควบคุมอุณหภูมิ"}</b>
          </span>
          <span>
            เลขพัสดุ: <b className="text-sb-pink2 font-mono">{order.trackingNo}</b>
          </span>
        </div>
      )}

      {order.status !== "PENDING_APPROVAL" &&
        order.status !== "CANCELLED" &&
        order.status !== "DELIVERED" && (
          <DeliverySlaNotice deliveryMethod={order.deliveryMethod} compact />
        )}

      {order.status === "PENDING_APPROVAL" && (
        <p className="rounded-xl bg-fuchsia-950/35 border border-fuchsia-600/50 p-4 text-sm text-fuchsia-200">
          คำสั่งซื้อนี้อยู่ระหว่างรอสรุปใบ PO และราคาล่าสุดจากโรงงาน เมื่อสรุปราคาเรียบร้อยแล้วระบบจะแจ้งยอดและส่ง QR ให้ชำระเงินทันทีครับ
        </p>
      )}

      {order.status === "CANCELLED" ? (
        <p className="rounded-xl bg-neutral-900 p-4 text-sm text-sb-mute">
          คำสั่งซื้อนี้ถูกยกเลิก หากมีข้อสงสัยติดต่อผ่านบอสบอทหรือ LINE OA ได้เลยครับ
        </p>
      ) : (
        <ol className="space-y-4">
          {TIMELINE_STEPS.map((step, idx) => {
            const done = step.match.includes(order.status);
            return (
              <li key={step.key} className="flex items-start gap-3.5">
                <div
                  className={`w-7 h-7 rounded-full shrink-0 grid place-items-center text-xs font-bold ${
                    done
                      ? "bg-sb-ok text-[#062214]"
                      : "bg-sb-panel2 border border-sb-line text-sb-mute"
                  }`}
                >
                  {idx + 1}
                </div>
                <div>
                  <p className={`font-display font-bold ${done ? "text-sb-ink" : "text-sb-mute"}`}>
                    {step.label}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {order.events.length > 0 && (
        <div className="border-t border-sb-line pt-4 space-y-1.5 text-xs">
          <p className="font-display font-bold text-sm">บันทึกเหตุการณ์</p>
          {order.events.map((ev, idx) => (
            <div key={idx} className="flex flex-wrap justify-between gap-2 text-sb-mute">
              <span>• {ev.note || ev.status}</span>
              <span>{formatDateTimeTH(ev.createdAt)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-sb-line pt-4 space-y-2 text-sm">
        <p className="font-display font-bold">รายการสินค้า</p>
        {order.items.map((item, idx) => (
          <div key={idx} className="flex justify-between text-sb-mute">
            <span>{item.productName} × {item.quantity}</span>
            <span className={order.status === "PENDING_APPROVAL" ? "text-xs text-fuchsia-300" : ""}>
              {order.status === "PENDING_APPROVAL" ? "รอสรุปราคา" : formatBaht(item.lineTotalBaht)}
            </span>
          </div>
        ))}
        {canCancel && (
          <div className="pt-3">
            <button
              type="button"
              onClick={onOpenCancel}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full border border-red-500/50 bg-red-950/25 text-red-300 hover:bg-red-900/40 text-xs font-display font-semibold transition"
            >
              <XCircle className="w-4 h-4" /> ยกเลิกคำสั่งซื้อ
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
