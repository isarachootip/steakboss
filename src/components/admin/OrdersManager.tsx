"use client";

import { useCallback, useEffect, useState } from "react";
import { Upload, Clock, Trash2 } from "lucide-react";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/domain/order";
import { BulkTrackingForm } from "./BulkTrackingForm";
import { ClearOrdersModal } from "./ClearOrdersModal";
import { DcFilterSelect } from "./DcFilterSelect";
import { OrderDetailCard, type AdminOrderRow } from "./OrderDetailCard";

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
    setMsg(
      res.ok
        ? data.warning || `อัปเดต ${orderNo} เรียบร้อย`
        : data.error || "อัปเดตไม่สำเร็จ"
    );
    if (res.ok) await loadOrders();
  }

  async function reviewSlip(orderNo: string, paymentId: string, decision: "APPROVE" | "REJECT") {
    const res = await fetch(`/api/admin/orders/${orderNo}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentId,
        decision,
        rejectReason: decision === "REJECT" ? "สลิปไม่ชัดเจนหรือยอดไม่ตรง" : "",
      }),
    });
    if (res.ok) {
      setMsg(decision === "APPROVE" ? `อนุมัติสลิป ${orderNo} แล้ว` : `ปฏิเสธสลิป ${orderNo} แล้ว`);
      await loadOrders();
    }
  }

  async function cancelExpired() {
    const res = await fetch("/api/cron/cancel-expired", { method: "POST" });
    const data = (await res.json()) as { cancelledCount?: number };
    setMsg(`ยกเลิกออเดอร์ค้างโอนเกินกำหนดแล้ว ${data.cancelledCount ?? 0} รายการ`);
    await loadOrders();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-3xl">
            จัดการคำสั่งซื้อ & จัดส่งรถเย็น
          </h1>
          <p className="text-sm text-sb-mute">
            ตรวจสลิป อัปเดตสถานะ พิมพ์ใบปะหน้า และแจ้งเลขพัสดุผ่าน LINE OA
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setBulkOpen((v) => !v)} className="sb-btn-dark text-xs">
            <Upload className="w-4 h-4" /> นำเข้าเลขพัสดุ CSV
          </button>
          {userRole !== "PACKER" && (
            <button type="button" onClick={cancelExpired} className="sb-btn-ghost min-h-[40px] px-4 text-xs">
              <Clock className="w-4 h-4" /> ล้างออเดอร์ค้างโอน 24 ชม.
            </button>
          )}
          {userRole === "OWNER" && (
            <button
              type="button"
              onClick={() => setClearOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/50 bg-red-950/30 px-3.5 py-2 text-xs font-bold text-red-300 hover:bg-red-900/40"
            >
              <Trash2 className="w-4 h-4" /> ล้างออเดอร์เก่าทั้งหมด
            </button>
          )}
        </div>
      </div>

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
            <option key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <DcFilterSelect enabled={userRole === "OWNER"} value={dcId} onChange={setDcId} />
      </div>

      <div className="space-y-3">
        {orders.length === 0 ? (
          <div className="sb-panel text-center text-sb-mute py-10">
            ไม่พบคำสั่งซื้อตามเงื่อนไข
          </div>
        ) : (
          orders.map((o) => (
            <OrderDetailCard
              key={o.orderNo}
              order={o}
              userRole={userRole}
              onSave={saveOrder}
              onReviewSlip={reviewSlip}
            />
          ))
        )}
      </div>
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
