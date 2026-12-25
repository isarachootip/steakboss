"use client";

import { useEffect, useState } from "react";
import { ORDER_STATUS_LABELS } from "@/domain/order";
import { CUSTOMER_CANCEL_REASONS, CancelOrderModal } from "./CancelOrderModal";
import { TrackingOrderResult, type TrackedOrder } from "./TrackingOrderResult";
import { TrackingSearchForm } from "./TrackingSearchForm";

export function TrackingTimeline({ initialOrderNo = "" }: { initialOrderNo?: string }) {
  const [orderNo, setOrderNo] = useState(initialOrderNo);
  const [phoneLast4, setPhoneLast4] = useState("");
  const [loadedViaSession, setLoadedViaSession] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  useEffect(() => {
    if (!initialOrderNo.trim()) return;
    let active = true;
    fetch(`/api/store/track/${encodeURIComponent(initialOrderNo.trim())}`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { order?: TrackedOrder };
        if (active && data.order) {
          setOrder(data.order);
          setLoadedViaSession(true);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [initialOrderNo]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    setOrder(null);
    setLoadedViaSession(false);
    try {
      const res = await fetch("/api/store/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNo, phoneLast4 }),
      });
      const data = (await res.json()) as { order?: TrackedOrder; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error || "ไม่พบคำสั่งซื้อ");
      } else {
        setOrder(data.order);
      }
    } catch {
      setError("ไม่สามารถเชื่อมต่อระบบได้");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmCancel(payload: { reason: string; phoneLast4?: string }) {
    if (!order) return;
    const res = await fetch(`/api/store/orders/${encodeURIComponent(order.orderNo)}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string; message?: string };
    if (!res.ok) throw new Error(data.error || "ยกเลิกคำสั่งซื้อไม่สำเร็จ");
    setOrder((prev) =>
      prev
        ? {
            ...prev,
            status: "CANCELLED",
            statusLabel: ORDER_STATUS_LABELS.CANCELLED,
            events: [
              ...prev.events,
              {
                status: "CANCELLED",
                note: payload.reason ? `ลูกค้ายกเลิกคำสั่งซื้อ: ${payload.reason}` : "ลูกค้ายกเลิกคำสั่งซื้อ",
                createdAt: new Date().toISOString(),
              },
            ],
          }
        : null
    );
    setNotice(data.message || `ยกเลิกคำสั่งซื้อ ${order.orderNo} เรียบร้อยแล้ว`);
    setCancelOpen(false);
  }

  return (
    <div className="space-y-6">
      <TrackingSearchForm
        orderNo={orderNo}
        phoneLast4={phoneLast4}
        busy={busy}
        onOrderNoChange={setOrderNo}
        onPhoneLast4Change={setPhoneLast4}
        onSubmit={onSubmit}
      />

      {notice && (
        <div className="sb-panel bg-emerald-950/40 border-emerald-700/50 text-emerald-200 text-sm">
          {notice}
        </div>
      )}

      {error && (
        <div className="sb-panel bg-red-950/40 border-red-800/50 text-red-200 text-sm">
          {error}
        </div>
      )}

      {order && (
        <TrackingOrderResult order={order} onOpenCancel={() => setCancelOpen(true)} />
      )}

      {cancelOpen && order && (
        <CancelOrderModal
          orderNo={order.orderNo}
          presetReasons={CUSTOMER_CANCEL_REASONS}
          requirePhoneLast4={!loadedViaSession}
          defaultPhoneLast4={phoneLast4}
          onClose={() => setCancelOpen(false)}
          onConfirm={handleConfirmCancel}
        />
      )}
    </div>
  );
}
