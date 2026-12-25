"use client";

import { useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { resizeSlipImageToDataUrl } from "@/lib/client-image-resize";
import type { OrderStatus } from "@/domain/order";

export interface OrderPaymentRow {
  id: string;
  status: string;
  slipUrl: string | null;
  provider: string;
  rejectReason: string | null;
}

export function OrderPaymentColumn({
  orderNo,
  orderStatus,
  paymentMethod,
  payments,
  userRole,
  onReviewSlip,
  onUploadSlip,
}: {
  orderNo: string;
  orderStatus: OrderStatus;
  paymentMethod: string;
  payments: OrderPaymentRow[];
  userRole: string;
  onReviewSlip: (orderNo: string, paymentId: string, decision: "APPROVE" | "REJECT") => Promise<void>;
  onUploadSlip: (orderNo: string, slipBase64: string) => Promise<void>;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const verifiedSlip = payments.find((p) => p.status === "VERIFIED");
  const pendingSlip = !verifiedSlip ? payments.find((p) => p.status === "PENDING") : undefined;
  const rejectedSlip =
    !verifiedSlip && !pendingSlip
      ? payments.find((p) => p.status === "REJECTED" && Boolean(p.slipUrl))
      : undefined;

  const canManageSlip = userRole !== "PACKER";
  const canUploadSlip =
    canManageSlip &&
    paymentMethod === "PROMPTPAY" &&
    !verifiedSlip &&
    (orderStatus === "PENDING_PAYMENT" || orderStatus === "SLIP_SUBMITTED");

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const resized = await resizeSlipImageToDataUrl(file);
      await onUploadSlip(orderNo, resized.dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "แนบสลิปไม่สำเร็จ");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="font-display font-bold">การชำระเงิน ({paymentMethod})</p>
      {pendingSlip && canManageSlip ? (
        <div className="space-y-2 bg-sb-panel2 rounded-xl p-3">
          <p className="text-xs text-amber-300 font-bold">มีสลิปรอแอดมินตรวจสอบ</p>
          {pendingSlip.rejectReason && (
            <p className="text-[11px] text-sb-mute">{pendingSlip.rejectReason}</p>
          )}
          {pendingSlip.slipUrl && (
            <img src={pendingSlip.slipUrl} alt="สลิป" className="max-h-40 rounded-lg" />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onReviewSlip(orderNo, pendingSlip.id, "APPROVE")}
              className="sb-btn min-h-[34px] px-3 text-xs flex-1"
            >
              อนุมัติ
            </button>
            <button
              type="button"
              onClick={() => onReviewSlip(orderNo, pendingSlip.id, "REJECT")}
              className="sb-btn-ghost min-h-[34px] px-3 text-xs flex-1"
            >
              ปฏิเสธ
            </button>
          </div>
        </div>
      ) : verifiedSlip ? (
        <div className="space-y-1.5 bg-sb-panel2 rounded-xl p-3">
          <p className="text-xs text-emerald-300 font-bold">
            ยืนยันสลิปแล้ว ({verifiedSlip.provider})
          </p>
          {verifiedSlip.slipUrl && (
            <img src={verifiedSlip.slipUrl} alt="สลิปยืนยันแล้ว" className="max-h-36 rounded-lg" />
          )}
        </div>
      ) : rejectedSlip && canManageSlip ? (
        <div className="space-y-2 bg-sb-panel2 rounded-xl p-3 border border-amber-500/30">
          <p className="text-xs text-amber-300 font-bold">สลิปล่าสุดไม่ผ่านตรวจอัตโนมัติ (REJECTED)</p>
          {rejectedSlip.rejectReason && (
            <p className="text-[11px] text-sb-mute">{rejectedSlip.rejectReason}</p>
          )}
          {rejectedSlip.slipUrl && (
            <img src={rejectedSlip.slipUrl} alt="สลิปล่าสุด" className="max-h-40 rounded-lg" />
          )}
          <button
            type="button"
            onClick={() => onReviewSlip(orderNo, rejectedSlip.id, "APPROVE")}
            className="sb-btn min-h-[34px] px-3 text-xs w-full"
          >
            อนุมัติรับยอดด้วยตนเอง
          </button>
        </div>
      ) : (
        <p className="text-xs text-sb-mute">
          {payments.length > 0
            ? `สถานะสลิปล่าสุด: ${payments[0]!.status}${payments[0]!.rejectReason ? ` (${payments[0]!.rejectReason})` : ""}`
            : "ยังไม่มีการแนบสลิป"}
        </p>
      )}

      {canUploadSlip && (
        <div className="space-y-1">
          <label className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-sb-gold/50 bg-sb-panel2/60 hover:border-sb-gold px-3 py-2 text-xs font-semibold text-sb-pink2 cursor-pointer transition">
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>{uploading ? "กำลังอัปโหลดและตรวจสลิป..." : "แนบสลิปแทนลูกค้า"}</span>
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              className="hidden"
              onChange={(e) => {
                void handleFileSelect(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {uploadError && <p className="text-[11px] text-red-300">{uploadError}</p>}
        </div>
      )}
    </div>
  );
}
