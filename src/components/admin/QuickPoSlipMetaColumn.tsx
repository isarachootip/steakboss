"use client";

export function QuickPoSlipMetaColumn({
  slipUrl,
  supplierName,
  receiptNo,
  expectedDate,
  note,
  receiveImmediately,
  onChangeSupplierName,
  onChangeReceiptNo,
  onChangeExpectedDate,
  onChangeNote,
  onChangeReceiveImmediately,
}: {
  slipUrl: string | null;
  supplierName: string;
  receiptNo: string;
  expectedDate: string;
  note: string;
  receiveImmediately: boolean;
  onChangeSupplierName: (v: string) => void;
  onChangeReceiptNo: (v: string) => void;
  onChangeExpectedDate: (v: string) => void;
  onChangeNote: (v: string) => void;
  onChangeReceiveImmediately: (v: boolean) => void;
}) {
  return (
    <div className="lg:col-span-4 space-y-2.5 text-xs">
      {slipUrl ? (
        <a
          href={slipUrl}
          target="_blank"
          rel="noreferrer"
          className="block rounded-xl overflow-hidden border border-sb-line bg-black"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={slipUrl}
            alt="ใบ Order โรงงาน"
            className="w-full max-h-[260px] object-contain"
          />
        </a>
      ) : (
        <div className="rounded-xl border border-dashed border-sb-line bg-sb-bgDeep p-6 text-center text-sb-mute">
          ยังไม่ได้อัปโหลดรูปใบ Order
        </div>
      )}

      <label className="block space-y-1">
        <span className="text-sb-mute">ผู้ขาย / โรงงาน *</span>
        <input
          value={supplierName}
          onChange={(e) => onChangeSupplierName(e.target.value)}
          placeholder="เช่น บริษัท SteakBoss หรือ โรงงานอ่างทอง"
          className="sb-input text-xs"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-sb-mute">เลขที่บิลโรงงาน</span>
          <input
            value={receiptNo}
            onChange={(e) => onChangeReceiptNo(e.target.value)}
            placeholder="เช่น T02004"
            className="sb-input text-xs"
          />
        </label>
        <label className="space-y-1">
          <span className="text-sb-mute">กำหนดส่ง *</span>
          <input
            type="date"
            value={expectedDate}
            onChange={(e) => onChangeExpectedDate(e.target.value)}
            className="sb-input text-xs"
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span className="text-sb-mute">หมายเหตุ PO</span>
        <textarea
          rows={2}
          value={note}
          onChange={(e) => onChangeNote(e.target.value)}
          placeholder="บันทึกเพิ่มเติม (หากบิลมีชื่อสมาชิก ระบบจะเก็บอ้างอิงไว้ให้ที่นี่)"
          className="sb-input text-xs"
        />
      </label>

      <label className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-2.5 cursor-pointer">
        <input
          type="checkbox"
          checked={receiveImmediately}
          onChange={(e) => onChangeReceiveImmediately(e.target.checked)}
          className="mt-0.5 accent-emerald-400"
        />
        <span className="space-y-0.5">
          <strong className="block text-emerald-200">รับสินค้าเข้าสต็อกทันที (Auto GRN)</strong>
          <span className="block text-[11px] text-sb-mute leading-snug">
            ออกใบรับสินค้าและบวกสต็อกเข้าคลังทันที (หากไม่ติ๊กจะเปิดเป็น PO สถานะรอรับสินค้าไว้ก่อน)
          </span>
        </span>
      </label>
    </div>
  );
}
