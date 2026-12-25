"use client";

import { useCallback, useEffect, useState } from "react";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/domain/order";
import { ADMIN_CANCEL_REASONS, CancelOrderModal } from "@/components/store/CancelOrderModal";
import { AdminCreateOrderModal } from "./AdminCreateOrderModal";
import { AdminOrdersHeader } from "./AdminOrdersHeader";
import { BulkTrackingForm } from "./BulkTrackingForm";
import { ClearOrdersModal } from "./ClearOrdersModal";
import { DcFilterSelect } from "./DcFilterSelect";
import { OrderDetailCard, type AdminOrderRow } from "./OrderDetailCard";
import {
  reviewAdminOrderSlipApi,
  uploadAdminOrderSlipApi,
} from "./admin-order-actions";

export function OrdersManager({ userRole }: { userRole: string }) {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [dcId, setDcId] = useState("");
  const [q, setQ] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("q") || "";
  });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [cancelOrderNo, setCancelOrderNo] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    const params = new URLSearchParams({ status: statusFilter, q });
    if (dcId) params.set("dcId", dcId);
    const res = await fetch(`/api/admin/orders?${params.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as { orders: AdminOrderRow[] };
      setOrders(data.orders);
    }
  }, [statusFilter, q, dcId]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function saveOrder(orderNo: string, formEl: HTMLFormElement) {
    const fd = new FormData(formEl);
    const res = await fetch(`/api/admin/orders/${orderNo}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: fd.get("status"),
        carrier: String(fd.get("carrier") || ""),
        trackingNo: String(fd.get("trackingNo") || ""),
        codSettled: fd.get("codSettled") === "on",
      }),
    });
    const data = (await res.json()) as { error?: string; warning?: string | null };
    setMsg(res.ok ? data.warning || `อัปเดต ${orderNo} เรียบร้อย` : data.error || "อัปเดตไม่สำเร็จ");
    if (res.ok) await loadOrders();
  }

  async function confirmAdminCancel(payload: { reason: string }) {
    if (!cancelOrderNo) return;
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(cancelOrderNo)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "CANCELLED",
        note: payload.reason ? `ยกเลิกโดยแอดมิน: ${payload.reason}` : "ยกเลิกออเดอร์โดยแอดมิน",
      }),
    });
    const data = (await res.json()) as { error?: string; warning?: string | null };
    if (!res.ok) throw new Error(data.error || "ยกเลิกคำสั่งซื้อไม่สำเร็จ");
    setMsg(data.warning || `ยกเลิกคำสั่งซื้อ ${cancelOrderNo} เรียบร้อยแล้ว`);
    setCancelOrderNo(null);
    await loadOrders();
  }

  async function reviewSlip(orderNo: string, paymentId: string, decision: "APPROVE" | "REJECT") {
    const res = await reviewAdminOrderSlipApi(orderNo, paymentId, decision);
    setMsg(res.message);
    if (res.ok) await loadOrders();
  }

  async function uploadSlip(orderNo: string, slipBase64: string) {
    const res = await uploadAdminOrderSlipApi(orderNo, slipBase64);
    setMsg(res.message);
    await loadOrders();
  }

  async function cancelExpired() {
    const res = await fetch("/api/cron/cancel-expired", { method: "POST" });
    const data = (await res.json()) as { cancelledCount?: number };
    setMsg(`ยกเลิกออเดอร์ค้างโอนเกินกำหนดแล้ว ${data.cancelledCount ?? 0} รายการ`);
    await loadOrders();
  }

  return (
    <div className="space-y-5">
      <AdminOrdersHeader
        userRole={userRole}
        onOpenCreateOrder={() => setCreateOpen(true)}
        onToggleBulk={() => setBulkOpen((v) => !v)}
        onCancelExpired={cancelExpired}
        onOpenClear={() => setClearOpen(true)}
      />

      {msg && (
        <div className="rounded-xl bg-sb-panel2 border border-sb-pink/40 px-4 py-2.5 text-sm text-sb-pink2">
          {msg}
        </div>
      )}

      {bulkOpen && (
        <BulkTrackingForm
          onDone={async (message) => {
            setMsg(message);
            setBulkOpen(false);
            await loadOrders();
          }}
        />
      )}

      <div className="flex flex-wrap gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ค้นหาเลขคำสั่งซื้อ / ชื่อ / เบอร์โทร..."
          className="sb-input max-w-xs text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sb-input max-w-[220px] text-sm"
        >
          <option value="all">ทุกสถานะ</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
          ))}
        </select>
        <DcFilterSelect enabled={userRole === "OWNER"} value={dcId} onChange={setDcId} />
      </div>

      <div className="space-y-3">
        {orders.length === 0 ? (
          <div className="sb-panel text-center text-sb-mute py-10">ไม่พบคำสั่งซื้อตามเงื่อนไข</div>
        ) : (
          orders.map((o) => (
            <OrderDetailCard
              key={o.orderNo}
              order={o}
              userRole={userRole}
              onSave={saveOrder}
              onReviewSlip={reviewSlip}
              onUploadSlip={uploadSlip}
              onRequestCancel={setCancelOrderNo}
            />
          ))
        )}
      </div>

      {createOpen && (
        <AdminCreateOrderModal
          dcId={dcId || undefined}
          onClose={() => setCreateOpen(false)}
          onCreated={async (orderNo) => {
            setMsg(`สร้างคำสั่งซื้อแทนลูกค้า ${orderNo} เรียบร้อยแล้ว`);
            await loadOrders();
          }}
        />
      )}

      {cancelOrderNo && (
        <CancelOrderModal
          orderNo={cancelOrderNo}
          title="ยืนยันยกเลิกคำสั่งซื้อ (แอดมิน)"
          description="ระบบจะคืนสต็อกที่ตัดไว้ ซิงก์ยกเลิก Auto-PO ยกเลิกค่าคอมมิชชัน และแจ้งลูกค้าอัตโนมัติ"
          presetReasons={ADMIN_CANCEL_REASONS}
          requirePhoneLast4={false}
          onClose={() => setCancelOrderNo(null)}
          onConfirm={confirmAdminCancel}
        />
      )}

      {clearOpen && (
        <ClearOrdersModal
          onClose={() => setClearOpen(false)}
          onCleared={async (res) => {
            setClearOpen(false);
            setMsg(`ล้างออเดอร์เก่าแล้ว ${res.deletedOrders} รายการ (สลิป ${res.deletedPayments}, คงลูกค้า ${res.preservedCustomers} คน)`);
            await loadOrders();
          }}
        />
      )}
    </div>
  );
}
