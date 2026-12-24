"use client";

import { useState } from "react";
import { Check, Copy, Plus, Trash2, Send } from "lucide-react";
import { formatBaht } from "@/lib/format";
import type { SaProductOption } from "./sa-portal-types";

interface DraftLine {
  productId: string;
  quantity: number;
}

export function SaAssistedOrderForm({
  products,
  onCreated,
}: {
  products: SaProductOption[];
  onCreated: () => void;
}) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<"COLD_CHAIN" | "FACTORY_PICKUP">("COLD_CHAIN");
  const [addressText, setAddressText] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<DraftLine[]>(
    products[0] ? [{ productId: products[0].id, quantity: 1 }] : []
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    orderNo: string;
    totalBaht: number;
    payUrl: string;
    shareMessage: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  function addLine() {
    if (!products[0]) return;
    setLines((prev) => [...prev, { productId: products[0]!.id, quantity: 1 }]);
  }

  function updateLine(idx: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function removeLine(idx: number) {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/sa/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          deliveryMethod,
          addressText,
          postalCode,
          note,
          items: lines,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        orderNo?: string;
        totalBaht?: number;
        payUrl?: string;
        shareMessage?: string;
      };
      if (!res.ok || !json.orderNo) {
        throw new Error(json.error || "สร้างคำสั่งซื้อไม่สำเร็จ");
      }
      setResult({
        orderNo: json.orderNo,
        totalBaht: json.totalBaht ?? 0,
        payUrl: json.payUrl ?? "",
        shareMessage: json.shareMessage ?? "",
      });
      setCustomerName("");
      setCustomerPhone("");
      setAddressText("");
      setPostalCode("");
      setNote("");
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyShareText() {
    if (!result) return;
    await navigator.clipboard.writeText(result.shareMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <form onSubmit={submitOrder} className="sb-panel space-y-4">
      <div>
        <h2 className="font-display font-bold text-lg">คีย์ออเดอร์แทนลูกค้า (รับคอมฯ 6%)</h2>
        <p className="text-xs text-sb-mute">
          ลูกค้าโอนเต็มจำนวนเข้าบัญชี DC ผ่านลิงก์ชำระเงิน ระบบคำนวณส่วนลด 10% อัตโนมัติเมื่อครบ 10 ชิ้นขึ้นไป
        </p>
      </div>

      {result && (
        <div className="rounded-xl border border-sb-ok/40 bg-sb-ok/10 p-4 space-y-2">
          <p className="text-sm font-bold text-sb-ok">
            สร้างออเดอร์ {result.orderNo} สำเร็จ · ยอดชำระ {formatBaht(result.totalBaht)}
          </p>
          <textarea readOnly rows={4} value={result.shareMessage} className="sb-input text-xs w-full" />
          <button type="button" onClick={copyShareText} className="sb-btn-pink text-xs">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? "คัดลอกข้อความส่งลูกค้าแล้ว" : "คัดลอกข้อความ + ลิงก์จ่ายเงินส่งให้ลูกค้า"}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <input required placeholder="ชื่อลูกค้า" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="sb-input text-sm" />
        <input required placeholder="เบอร์โทรลูกค้า (เช่น 0812345678)" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="sb-input text-sm" />
      </div>

      <div className="flex gap-2 text-xs">
        <button type="button" onClick={() => setDeliveryMethod("COLD_CHAIN")} className={`px-3 py-1.5 rounded-lg border ${deliveryMethod === "COLD_CHAIN" ? "bg-sb-pink text-[#1a1205] font-bold border-sb-pink" : "border-sb-line text-sb-mute"}`}>
          ส่งรถเย็น (Cold Chain)
        </button>
        <button type="button" onClick={() => setDeliveryMethod("FACTORY_PICKUP")} className={`px-3 py-1.5 rounded-lg border ${deliveryMethod === "FACTORY_PICKUP" ? "bg-sb-pink text-[#1a1205] font-bold border-sb-pink" : "border-sb-line text-sb-mute"}`}>
          รับเองที่ DC
        </button>
      </div>

      {deliveryMethod === "COLD_CHAIN" && (
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <input required placeholder="ที่อยู่จัดส่ง" value={addressText} onChange={(e) => setAddressText(e.target.value)} className="sb-input text-sm" />
          <input required placeholder="รหัสไปรษณีย์" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className="sb-input text-sm" />
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-sb-mute">รายการสินค้า</span>
          <button type="button" onClick={addLine} className="text-xs text-sb-pink2 inline-flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> เพิ่มรายการ
          </button>
        </div>
        {lines.map((line, idx) => (
          <div key={idx} className="grid grid-cols-[1fr_90px_36px] gap-2 items-center">
            <select
              value={line.productId}
              onChange={(e) => updateLine(idx, { productId: e.target.value })}
              className="sb-input text-xs"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatBaht(p.priceBaht)})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={999}
              value={line.quantity}
              onChange={(e) => updateLine(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })}
              className="sb-input text-xs text-center"
            />
            <button type="button" onClick={() => removeLine(idx)} disabled={lines.length <= 1} className="w-9 h-9 rounded-lg bg-sb-panel2 grid place-items-center text-sb-mute disabled:opacity-30">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <input placeholder="หมายเหตุถึงทีมแพ็ค (ไม่บังคับ)" value={note} onChange={(e) => setNote(e.target.value)} className="sb-input text-sm w-full" />

      <button type="submit" disabled={submitting} className="sb-btn-pink w-full text-sm">
        <Send className="w-4 h-4" />
        {submitting ? "กำลังสร้างออเดอร์..." : "สร้างออเดอร์ & รับลิงก์ส่งลูกค้าชำระเงิน"}
      </button>
    </form>
  );
}
