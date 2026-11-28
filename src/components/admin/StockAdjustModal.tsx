"use client";

import Link from "next/link";
import { useState } from "react";
import { ClipboardList, PackageMinus, PackagePlus, SlidersHorizontal } from "lucide-react";
import {
  normalizeAdjustmentInput,
  type StockAdjustMode,
} from "@/domain/stock-movement";
import type { EnrichedProduct } from "@/services/product.service";

const DEFAULT_REASONS: Record<StockAdjustMode, string> = {
  ADJUST_IN: "ปรับเพิ่มยอดสต็อก / ตรวจนับเกิน / รับคืนเข้าคลัง",
  ADJUST_OUT: "ตัดยอดของเสีย / ชำรุด / เบิกใช้ / ตรวจนับขาด",
  SET_COUNT: "ปรับยอดตามการตรวจนับสต็อกจริง",
};

export function StockAdjustModal({
  product,
  onClose,
  onDone,
}: {
  product: EnrichedProduct;
  onClose: () => void;
  onDone: (msg: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<StockAdjustMode>("ADJUST_IN");
  const [qty, setQty] = useState<number>(1);
  const [reason, setReason] = useState<string>(DEFAULT_REASONS.ADJUST_IN);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  let preview: { deltaQty: number; type: "ADJUST_IN" | "ADJUST_OUT"; nextStock: number } | null = null;
  let previewErr: string | null = null;
  try {
    preview = normalizeAdjustmentInput({ mode, qty, currentStock: product.stockQty });
  } catch (err) {
    previewErr = err instanceof Error ? err.message : "จำนวนไม่ถูกต้อง";
  }

  function switchMode(nextMode: StockAdjustMode) {
    setMode(nextMode);
    setError(null);
    setReason(DEFAULT_REASONS[nextMode]);
    setQty(nextMode === "SET_COUNT" ? product.stockQty : 1);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!preview) {
      setError(previewErr || "กรุณาระบุจำนวนให้ถูกต้อง");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/admin/products/${product.id}/stock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deltaQty: preview.deltaQty,
        type: preview.type,
        reason,
      }),
    });
    const data = (await res.json()) as { error?: string };
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "ปรับสต็อกไม่สำเร็จ");
      return;
    }
    const sign = preview.deltaQty > 0 ? `+${preview.deltaQty}` : String(preview.deltaQty);
    onClose();
    await onDone(
      `บันทึก ${preview.type} สำหรับ ${product.sku} (${sign} ซอง → คงเหลือ ${preview.nextStock} ซอง) แล้ว`
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-4">
      <form onSubmit={onSubmit} className="sb-panel w-full max-w-md space-y-4">
        <div>
          <h2 className="font-display font-bold text-xl">ปรับสต็อก (Adjust IN / OUT)</h2>
          <p className="text-xs text-sb-mute mt-1">
            {product.name} · SKU: <span className="font-mono text-sb-pink2">{product.sku}</span> · คงเหลือปัจจุบัน:{" "}
            <span className="font-bold text-sb-ink">{product.stockQty}</span> ซอง
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => switchMode("ADJUST_IN")}
            className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition ${
              mode === "ADJUST_IN"
                ? "border-sb-ok bg-sb-ok/15 text-sb-ok"
                : "border-sb-line text-sb-mute hover:border-sb-ink/40"
            }`}
          >
            <PackagePlus className="w-4 h-4" />
            <span>เพิ่มยอด (IN)</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode("ADJUST_OUT")}
            className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition ${
              mode === "ADJUST_OUT"
                ? "border-sb-orange bg-sb-orange/15 text-sb-orange"
                : "border-sb-line text-sb-mute hover:border-sb-ink/40"
            }`}
          >
            <PackageMinus className="w-4 h-4" />
            <span>ตัดยอด (OUT)</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode("SET_COUNT")}
            className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition ${
              mode === "SET_COUNT"
                ? "border-sb-pink bg-sb-pink/15 text-sb-pink2"
                : "border-sb-line text-sb-mute hover:border-sb-ink/40"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>ตรวจนับจริง</span>
          </button>
        </div>

        <label className="block space-y-1 text-sm font-semibold">
          <span>
            {mode === "ADJUST_IN"
              ? "จำนวนที่เพิ่มยอดเข้า (ซอง)"
              : mode === "ADJUST_OUT"
                ? "จำนวนที่ตัดยอดออก (ซอง)"
                : "ยอดสต็อกที่นับได้จริง (ซอง)"}
          </span>
          <input
            type="number"
            min={mode === "SET_COUNT" ? 0 : 1}
            max={mode === "ADJUST_OUT" ? Math.max(1, product.stockQty) : 100000}
            required
            value={Number.isNaN(qty) ? "" : qty}
            onChange={(e) => setQty(Number(e.target.value))}
            className="sb-input"
          />
        </label>

        <div className="rounded-xl bg-sb-panel2 border border-sb-line px-3.5 py-2.5 text-xs flex items-center justify-between">
          <span className="text-sb-mute">สรุปยอดหลังปรับ:</span>
          {preview ? (
            <span className="font-bold">
              {product.stockQty} →{" "}
              <span className={preview.deltaQty > 0 ? "text-sb-ok" : "text-sb-orange"}>
                {preview.nextStock} ซอง ({preview.deltaQty > 0 ? `+${preview.deltaQty}` : preview.deltaQty})
              </span>
            </span>
          ) : (
            <span className="text-amber-300">{previewErr}</span>
          )}
        </div>

        <label className="block space-y-1 text-sm font-semibold">
          <span>เหตุผล</span>
          <input
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="sb-input"
          />
        </label>

        <div className="rounded-xl bg-sb-panel2/60 border border-sb-line px-3 py-2 text-xs text-sb-mute flex items-center justify-between gap-2">
          <span>รับสินค้าเข้าจากซัพพลายเออร์ตามใบสั่งซื้อ?</span>
          <Link
            href="/admin/purchase-orders"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-sb-pink2 font-semibold hover:underline shrink-0"
          >
            <ClipboardList className="w-3.5 h-3.5" /> เปิด PO
          </Link>
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}

        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="sb-btn-ghost text-sm">
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving || !preview}
            className="sb-btn text-sm disabled:opacity-50"
          >
            {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกสต็อก"}
          </button>
        </div>
      </form>
    </div>
  );
}
