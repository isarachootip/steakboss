"use client";

import Link from "next/link";
import { CheckCircle2, ClockAlert, XCircle } from "lucide-react";
import type { ApproveAutoPoPricingInput } from "@/schemas/purchase-order.schema";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import { AutoPoPricingEditor } from "./AutoPoPricingEditor";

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
  onApprove: (pricing?: ApproveAutoPoPricingInput) => Promise<void>;
  onReject: () => Promise<void>;
}) {
  if (order.status !== "PENDING_APPROVAL") return null;

  const hasOrderPricingItems = Boolean(order.sourceOrder?.items?.length);

  return (
    <section className="no-print sb-panel bg-fuchsia-950/35 border-fuchsia-600/50 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <ClockAlert className="w-6 h-6 text-fuchsia-300 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="font-display font-bold text-lg text-fuchsia-100">
              ใบสั่งซื้ออัตโนมัติ (Auto-PO) รอสรุปราคาจากโรงงานและอนุมัติ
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
              ระบบยังไม่แจ้งราคาให้ลูกค้าจนกว่าคุณจะสรุปราคาจากโรงงานและกดอนุมัติ — สามารถกด &ldquo;แก้ไข PO&rdquo; เพื่อปรับจำนวน/ต้นทุนก่อนได้
            </p>
          </div>
        </div>

        {canManage && !hasOrderPricingItems && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onApprove()}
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

      {canManage && hasOrderPricingItems && order.sourceOrder && (
        <AutoPoPricingEditor
          key={`${order.sourceOrder.id}-${order.sourceOrder.totalBaht ?? 0}`}
          sourceOrder={order.sourceOrder}
          busy={busy}
          onApprove={(pricing) => onApprove(pricing)}
          onReject={onReject}
        />
      )}
    </section>
  );
}
