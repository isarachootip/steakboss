"use client";

import { useState } from "react";
import { AlertTriangle, X } from "lucide-react";

export const CUSTOMER_CANCEL_REASONS = [
  "สั่งสินค้าผิดรายการ / ผิดจำนวน",
  "ต้องการแก้ไขที่อยู่จัดส่ง",
  "เปลี่ยนใจ / ไม่สะดวกรับสินค้า",
] as const;

export const ADMIN_CANCEL_REASONS = [
  "ลูกค้าขอยกเลิกคำสั่งซื้อ",
  "สินค้าหมด / ไม่สามารถจัดส่งได้",
  "สลิปไม่ถูกต้อง / ไม่ได้รับยอดโอน",
] as const;

export interface CancelOrderModalProps {
  orderNo: string;
  title?: string;
  description?: string;
  presetReasons: readonly string[];
  requirePhoneLast4?: boolean;
  defaultPhoneLast4?: string;
  onClose: () => void;
  onConfirm: (payload: { reason: string; phoneLast4?: string }) => Promise<void>;
}

export function CancelOrderModal({
  orderNo,
  title = "ยืนยันยกเลิกคำสั่งซื้อ",
  description = "เมื่อยกเลิกแล้วจะไม่สามารถกู้คืนคำสั่งซื้อนี้ได้",
  presetReasons,
  requirePhoneLast4 = false,
  defaultPhoneLast4 = "",
  onClose,
  onConfirm,
}: CancelOrderModalProps) {
  const [reason, setReason] = useState("");
  const [phoneLast4, setPhoneLast4] = useState(defaultPhoneLast4);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanLast4 = phoneLast4.replace(/\D/g, "").slice(0, 4);
    if (requirePhoneLast4 && cleanLast4.length !== 4) {
      setError("กรุณากรอกเบอร์โทร 4 ตัวท้ายให้ครบ 4 หลัก");
      return;
    }

    setSubmitting(true);
    try {
      await onConfirm({
        reason: reason.trim(),
        ...(requirePhoneLast4 ? { phoneLast4: cleanLast4 } : {}),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "ยกเลิกคำสั่งซื้อไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-3xl bg-sb-panel border border-sb-line p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-red-500/15 border border-red-500/40 grid place-items-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-red-400" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg">{title}</h2>
              <p className="text-xs text-sb-pink2 font-mono">{orderNo}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-sb-panel2 grid place-items-center"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-sb-mute">{description}</p>

        {requirePhoneLast4 && (
          <label className="block space-y-1 text-xs font-semibold">
            <span>ยืนยันเบอร์โทร 4 ตัวท้ายของคำสั่งซื้อ *</span>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={4}
              required
              value={phoneLast4}
              onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="เช่น 5678"
              className="sb-input text-sm tracking-widest font-mono"
            />
          </label>
        )}

        <div className="space-y-2">
          <p className="text-xs font-semibold text-sb-mute">เหตุผลการยกเลิก (ไม่บังคับ)</p>
          <div className="flex flex-wrap gap-1.5">
            {presetReasons.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className={`px-2.5 py-1 rounded-full text-xs border transition ${
                  reason === preset
                    ? "border-sb-gold bg-sb-gold/15 text-sb-pink2 font-semibold"
                    : "border-sb-line bg-sb-panel2 text-sb-mute hover:text-sb-ink"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            type="text"
            maxLength={240}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="ระบุเหตุผลเพิ่มเติม..."
            className="sb-input text-sm"
          />
        </div>

        {error && (
          <div className="rounded-xl bg-red-950/50 border border-red-700/60 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="sb-btn-ghost flex-1 min-h-[42px] text-sm"
          >
            ปิดไว้ก่อน
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 min-h-[42px] px-4 rounded-full bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm transition disabled:opacity-50"
          >
            {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกคำสั่งซื้อ"}
          </button>
        </div>
      </form>
    </div>
  );
}
