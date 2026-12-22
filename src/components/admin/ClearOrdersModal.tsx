"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { CLEAR_ORDERS_CONFIRM_PHRASE } from "@/schemas/clear-orders.schema";
import type { ClearOrdersResult, ClearOrdersSummary } from "@/services/order-clear.service";
import { AdminModalShell } from "./AdminModalShell";

export function ClearOrdersModal({
  onClose,
  onCleared,
}: {
  onClose: () => void;
  onCleared: (result: ClearOrdersResult) => void;
}) {
  const [summary, setSummary] = useState<ClearOrdersSummary | null>(null);
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/orders/clear")
      .then((r) => r.json())
      .then((d: { summary?: ClearOrdersSummary; error?: string }) => {
        if (d.summary) setSummary(d.summary);
        else if (d.error) setErr(d.error);
      })
      .catch(() => setErr("โหลดข้อมูลสรุปออเดอร์ไม่สำเร็จ"));
  }, []);

  const canSubmit = confirmPhrase.trim() === CLEAR_ORDERS_CONFIRM_PHRASE && !loading;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/orders/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmPhrase: confirmPhrase.trim() }),
      });
      const data = (await res.json()) as {
        error?: string;
        result?: ClearOrdersResult;
      };
      if (!res.ok || !data.result) {
        setErr(data.error || "ล้างออเดอร์เก่าไม่สำเร็จ");
        return;
      }
      onCleared(data.result);
    } catch {
      setErr("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AdminModalShell
      title="ล้างออเดอร์เก่าทั้งหมด"
      onClose={onClose}
      disableClose={loading}
      panelClassName="max-w-lg space-y-4 border-red-500/40"
    >
      <div className="flex items-start gap-3 rounded-xl bg-red-950/30 border border-red-500/40 p-3 text-xs">
        <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold text-red-300">การลบนี้ไม่สามารถย้อนกลับได้</p>
          <p className="text-sb-mute">
            ระบบจะลบเฉพาะ <b>ออเดอร์ทั้งหมด, รายการในออเดอร์, ประวัติสถานะ และสลิป</b> โดย
            <b>คงใบ PO, สต็อกสินค้า, ลูกค้า (รวม Guest), แชท และบัญชีรายรับ–รายจ่ายไว้ครบ</b>
          </p>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-2.5">
            <span className="text-sb-mute block">ออเดอร์ที่จะลบ</span>
            <strong className="text-base text-red-300">{summary.orders} รายการ</strong>
          </div>
          <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-2.5">
            <span className="text-sb-mute block">สลิปชำระเงิน</span>
            <strong className="text-base text-red-300">{summary.payments} รายการ</strong>
          </div>
          <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-2.5">
            <span className="text-sb-mute block">PO / ลูกค้า (เก็บไว้)</span>
            <strong className="text-base text-sb-ok">
              {summary.preservedPurchaseOrders} / {summary.preservedCustomers}
            </strong>
          </div>
        </div>
      )}

      {err && (
        <div className="rounded-xl bg-red-950/50 border border-red-500/50 px-3 py-2 text-xs text-red-300">
          {err}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <label className="block space-y-1 text-xs">
          <span className="text-sb-mute">
            พิมพ์คำว่า <code className="text-red-300 font-mono">{CLEAR_ORDERS_CONFIRM_PHRASE}</code>{" "}
            เพื่อยืนยัน
          </span>
          <input
            type="text"
            value={confirmPhrase}
            onChange={(e) => setConfirmPhrase(e.target.value)}
            placeholder={CLEAR_ORDERS_CONFIRM_PHRASE}
            className="sb-input text-sm font-mono"
            autoComplete="off"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2 border-t border-sb-line">
          <button type="button" disabled={loading} onClick={onClose} className="sb-btn-dark text-sm">
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold bg-red-600 text-white hover:bg-red-500 disabled:opacity-40"
          >
            <Trash2 className="w-4 h-4" />
            {loading ? "กำลังล้าง..." : "ยืนยันล้างออเดอร์ทั้งหมด"}
          </button>
        </div>
      </form>
    </AdminModalShell>
  );
}
