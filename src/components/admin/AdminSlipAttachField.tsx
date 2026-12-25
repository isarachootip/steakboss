"use client";

import { useState } from "react";
import { Loader2, Trash2, Upload } from "lucide-react";
import { formatFileSize, resizeSlipImageToDataUrl } from "@/lib/client-image-resize";

interface AdminSlipAttachFieldProps {
  slipBase64: string | null;
  slipTransRef: string;
  onChangeSlip: (next: string | null) => void;
  onChangeTransRef: (next: string) => void;
  disabled?: boolean;
}

export function AdminSlipAttachField({
  slipBase64,
  slipTransRef,
  onChangeSlip,
  onChangeTransRef,
  disabled = false,
}: AdminSlipAttachFieldProps) {
  const [resizing, setResizing] = useState(false);
  const [sizeInfo, setSizeInfo] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setResizing(true);
    setFileError(null);
    try {
      const resized = await resizeSlipImageToDataUrl(file);
      onChangeSlip(resized.dataUrl);
      setSizeInfo(
        resized.originalBytes > resized.resizedBytes
          ? `ย่อรูปแล้ว ${formatFileSize(resized.resizedBytes)} (จาก ${formatFileSize(resized.originalBytes)})`
          : `ขนาดไฟล์ ${formatFileSize(resized.resizedBytes)}`
      );
    } catch {
      setFileError("ไม่สามารถอ่านไฟล์รูปสลิปนี้ได้ กรุณาลองเลือกไฟล์ใหม่");
    } finally {
      setResizing(false);
    }
  }

  function clearSlip() {
    onChangeSlip(null);
    onChangeTransRef("");
    setSizeInfo(null);
    setFileError(null);
  }

  return (
    <div className="space-y-2.5 rounded-2xl bg-sb-panel2/60 border border-sb-line p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-display font-bold text-sb-pink2">
          3. แนบสลิปโอนเงิน (ถ้าลูกค้าโอนแล้ว — ไม่บังคับ)
        </p>
        {slipBase64 && (
          <button
            type="button"
            disabled={disabled}
            onClick={clearSlip}
            className="inline-flex items-center gap-1 text-[11px] text-red-300 hover:text-red-200"
          >
            <Trash2 className="w-3 h-3" /> ล้างสลิป
          </button>
        )}
      </div>

      <p className="text-[11px] text-sb-mute">
        รองรับสลิปที่ลูกค้าโอนล่วงหน้าก่อนคีย์ออเดอร์ (ย้อนหลังไม่เกิน 7 วัน) ระบบจะตรวจยอดและบัญชีให้อัตโนมัติ หากไม่ผ่านจะเก็บไว้ให้แอดมินกดอนุมัติได้ทันที
      </p>

      <div className="flex flex-col sm:flex-row gap-2.5 items-start">
        <label className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 rounded-xl border border-dashed border-sb-line bg-sb-panel hover:border-sb-gold/60 px-3 py-2.5 text-xs cursor-pointer transition">
          {resizing ? (
            <Loader2 className="w-4 h-4 animate-spin text-sb-gold" />
          ) : (
            <Upload className="w-4 h-4 text-sb-pink2" />
          )}
          <span className="font-semibold">
            {resizing
              ? "กำลังย่อรูปสลิป..."
              : slipBase64
                ? "เปลี่ยนรูปสลิปโอนเงิน"
                : "คลิกเลือกรูปสลิปจากเครื่อง"}
          </span>
          <input
            type="file"
            accept="image/*"
            disabled={disabled || resizing}
            className="hidden"
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>

        {slipBase64 && (
          <input
            value={slipTransRef}
            onChange={(e) => onChangeTransRef(e.target.value)}
            disabled={disabled}
            placeholder="เลขอ้างอิงสลิป (ถ้ามี)"
            className="sb-input min-h-[40px] text-xs sm:w-52"
          />
        )}
      </div>

      {fileError && <p className="text-[11px] text-red-300">{fileError}</p>}

      {slipBase64 && (
        <div className="flex items-center gap-3 rounded-xl bg-sb-panel border border-sb-line p-2">
          <img
            src={slipBase64}
            alt="ตัวอย่างสลิปที่แนบ"
            className="h-20 w-auto rounded-lg object-contain bg-black/30"
          />
          <div className="text-[11px] text-sb-mute space-y-0.5">
            <p className="font-semibold text-sb-ink">พร้อมส่งตรวจสลิปทันทีเมื่อสร้างออเดอร์</p>
            {sizeInfo && <p>{sizeInfo}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
