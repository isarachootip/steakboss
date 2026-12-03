"use client";

import { ExternalLink } from "lucide-react";

export function SupplierSlipPreviewColumn({
  slipUrl,
  receiptNo,
  note,
  onChangeReceiptNo,
  onChangeNote,
}: {
  slipUrl: string | null;
  receiptNo: string;
  note: string;
  onChangeReceiptNo: (val: string) => void;
  onChangeNote: (val: string) => void;
}) {
  return (
    <div className="lg:col-span-4 space-y-3">
      {slipUrl ? (
        <div className="rounded-xl border border-sb-line bg-black/50 p-2 space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={slipUrl}
            alt="เอกสารสลิป Order โรงงาน"
            className="w-full max-h-[420px] object-contain rounded-lg"
          />
          <a
            href={slipUrl}
            target="_blank"
            rel="noreferrer"
            className="sb-btn-ghost text-xs w-full justify-center inline-flex items-center gap-1"
          >
            <ExternalLink className="w-3.5 h-3.5" /> เปิดดูรูปขนาดเต็ม
          </a>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-sb-line bg-sb-bgDeep py-10 px-4 text-center text-xs text-sb-mute">
          ยังไม่ได้แนบรูปเอกสาร
          <br />
          อัปโหลดเพื่อให้ AI อ่าน หรือกรอกราคาด้านขวาได้ทันที
        </div>
      )}

      <label className="block space-y-1 text-xs">
        <span className="text-sb-mute">เลขบิล / เลขอ้างอิงโรงงาน (เช่น T02003)</span>
        <input
          value={receiptNo}
          onChange={(e) => onChangeReceiptNo(e.target.value)}
          placeholder="เช่น T02003"
          className="sb-input text-sm"
        />
      </label>

      <label className="block space-y-1 text-xs">
        <span className="text-sb-mute">หมายเหตุเพิ่มเติม (เก็บในใบ PO)</span>
        <textarea
          rows={3}
          value={note}
          onChange={(e) => onChangeNote(e.target.value)}
          placeholder="เช่น ค่าส่งรถเย็น / ส่งรอบเช้า"
          className="sb-input text-sm"
        />
      </label>
    </div>
  );
}
