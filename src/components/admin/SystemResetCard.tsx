"use client";

import { useState } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { SYSTEM_RESET_CONFIRM_PHRASE } from "@/schemas/system-reset.schema";
import type {
  SystemResetResult,
  SystemResetSummary,
} from "@/services/system-reset.service";

interface SystemResetCardProps {
  initialSummary: SystemResetSummary;
}

export function SystemResetCard({ initialSummary }: SystemResetCardProps) {
  const [summary, setSummary] = useState<SystemResetSummary>(initialSummary);
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [includeChats, setIncludeChats] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SystemResetResult | null>(null);

  const canSubmit = confirmPhrase.trim() === SYSTEM_RESET_CONFIRM_PHRASE && !loading;

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/admin/system/reset-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmPhrase: confirmPhrase.trim(), includeChats }),
      });
      const data = (await res.json()) as {
        error?: string;
        result?: SystemResetResult;
        summary?: SystemResetSummary;
      };
      if (!res.ok || !data.result) {
        setError(data.error || "รีเซ็ตข้อมูลไม่สำเร็จ");
        return;
      }
      setResult(data.result);
      if (data.summary) setSummary(data.summary);
      setConfirmPhrase("");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="sb-panel border border-red-500/40 bg-red-950/15 space-y-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
        <div>
          <h2 className="font-display font-bold text-lg text-red-300">
            เตรียมเปิดขายจริง — รีเซ็ตสต็อกเป็น 0 และลบข้อมูลทดสอบ
          </h2>
          <p className="text-xs text-sb-mute mt-0.5">
            ลบออเดอร์ทดสอบ, สลิป, PO, GRN, ประวัติเคลื่อนไหวสต็อก และปรับสต็อกสินค้าทุก SKU เป็น 0
            โดย<b>คงข้อมูลลูกค้าทั้งหมด (รวมลูกค้า Guest)</b>, สินค้า, พนักงาน และการตั้งค่าร้านไว้ครบ
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-xl bg-sb-bgDeep/80 border border-sb-line p-2.5">
          <span className="text-sb-mute block">ออเดอร์ / สลิป</span>
          <strong className="text-base">{summary.orders} / {summary.payments}</strong>
        </div>
        <div className="rounded-xl bg-sb-bgDeep/80 border border-sb-line p-2.5">
          <span className="text-sb-mute block">PO / ใบรับสินค้า GRN</span>
          <strong className="text-base">{summary.purchaseOrders} / {summary.goodsReceipts}</strong>
        </div>
        <div className="rounded-xl bg-sb-bgDeep/80 border border-sb-line p-2.5">
          <span className="text-sb-mute block">ประวัติสต็อก / SKU มีสต็อก</span>
          <strong className="text-base">{summary.stockMovements} / {summary.productsWithStock}</strong>
        </div>
        <div className="rounded-xl bg-sb-bgDeep/80 border border-sb-line p-2.5">
          <span className="text-sb-mute block">ห้องแชท / ลูกค้า (เก็บไว้)</span>
          <strong className="text-base text-sb-ok">
            {summary.chatThreads} / {summary.customers} คน
          </strong>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-950/50 border border-red-500/50 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-xl bg-emerald-950/40 border border-emerald-600/50 px-3.5 py-2.5 text-xs text-emerald-200 space-y-1">
          <p className="font-bold text-sm text-sb-ok">รีเซ็ตข้อมูลทดสอบและตั้งสต็อกเป็น 0 เรียบร้อยแล้ว</p>
          <p>
            ตั้งสต็อกเป็น 0 จำนวน {result.zeroedProducts} SKU · ลบออเดอร์ {result.deletedOrders} ·
            สลิป {result.deletedPayments} · PO {result.deletedPurchaseOrders} ·
            GRN {result.deletedGoodsReceipts} · ประวัติสต็อก {result.deletedStockMovements} ·
            ห้องแชท {result.deletedChatThreads}
          </p>
          <p>
            คงข้อมูลลูกค้าไว้ทั้งหมด {result.preservedCustomers} คน (บันทึกจากลูกค้า Guest เพิ่ม {result.backfilledCustomers} คน)
          </p>
        </div>
      )}

      <form onSubmit={handleReset} className="space-y-3 pt-1">
        <label className="flex items-center gap-2 text-xs text-sb-mute cursor-pointer">
          <input
            type="checkbox"
            checked={includeChats}
            onChange={(e) => setIncludeChats(e.target.checked)}
            className="w-4 h-4 accent-red-500"
          />
          <span>ลบประวัติแชททดสอบใน Inbox ด้วย (ChatThread / ChatMessage)</span>
        </label>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={confirmPhrase}
            onChange={(e) => setConfirmPhrase(e.target.value)}
            placeholder={`พิมพ์ ${SYSTEM_RESET_CONFIRM_PHRASE} เพื่อยืนยัน`}
            className="sb-input text-sm font-mono flex-1"
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold bg-red-600 text-white hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed transition shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            {loading ? "กำลังรีเซ็ต..." : "ตั้งสต็อก = 0 & ลบ Test Transaction"}
          </button>
        </div>
      </form>
    </div>
  );
}
