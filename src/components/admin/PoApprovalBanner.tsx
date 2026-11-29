"use client";

import Link from "next/link";
import { CheckCircle2, ClockAlert, XCircle } from "lucide-react";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";

export function PoApprovalBanner({
  order,
  canManage,
  busy,
  onApprove,
  onReject,
}: {
  order: PurchaseOrderDetailDto;
  canManage: boolean;
  busy: boolean;
  onApprove: () => Promise<void>;
  onReject: () => Promise<void>;
}) {
  if (order.status !== "PENDING_APPROVAL") return null;

  return (
    <section className="no-print sb-panel bg-fuchsia-950/35 border-fuchsia-600/50 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <ClockAlert className="w-6 h-6 text-fuchsia-300 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="font-display font-bold text-lg text-fuchsia-100">
              ใบสั่งซื้ออัตโนมัติ (Auto-PO) รอแอดมินตรวจสอบและอนุมัติ
            </h2>
            {order.sourceOrder && (
              <p className="text-sm text-fuchsia-200">
                เชื่อมโยงออเดอร์ลูกค้า:{" "}
                <Link
                  href={`/admin/orders?q=${encodeURIComponent(order.sourceOrder.orderNo)}`}
                  className="font-mono font-bold underline hover:text-white"
                >
                  {order.sourceOrder.orderNo}
                </Link>{" "}
                — คุณ{order.sourceOrder.customerName} ({order.sourceOrder.customerPhone})
              </p>
            )}
            <p className="text-xs text-sb-mute">
              ตรวจสอบสต็อกคงเหลือล่าสุดในตารางด้านล่าง สามารถกด &ldquo;แก้ไข PO&rdquo; เพื่อปรับจำนวนหรือกำหนดส่งก่อนกดอนุมัติได้ — เมื่ออนุมัติแล้วระบบจะเปิดให้ลูกค้าชำระเงินและส่ง QR ทันที
            </p>
          </div>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onApprove}
              className="sb-btn text-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy ? "กำลังดำเนินการ..." : "อนุมัติสั่งซื้อ (Approve)"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onReject}
              className="sb-btn-dark text-sm text-sb-orange border border-sb-orange/40"
            >
              <XCircle className="w-4 h-4" /> ปฏิเสธ & ยกเลิกออเดอร์
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
