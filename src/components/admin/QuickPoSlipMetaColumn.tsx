"use client";

import type { CustomerType } from "@/domain/quick-po";

export function QuickPoSlipMetaColumn({
  slipUrl,
  customerName,
  customerPhone,
  receiptNo,
  expectedDate,
  customerType,
  taxCompanyName,
  note,
  onChangeCustomerName,
  onChangeCustomerPhone,
  onChangeReceiptNo,
  onChangeExpectedDate,
  onChangeCustomerType,
  onChangeTaxCompanyName,
  onChangeNote,
}: {
  slipUrl: string | null;
  customerName: string;
  customerPhone: string;
  receiptNo: string;
  expectedDate: string;
  customerType: CustomerType;
  taxCompanyName: string;
  note: string;
  onChangeCustomerName: (v: string) => void;
  onChangeCustomerPhone: (v: string) => void;
  onChangeReceiptNo: (v: string) => void;
  onChangeExpectedDate: (v: string) => void;
  onChangeCustomerType: (v: CustomerType) => void;
  onChangeTaxCompanyName: (v: string) => void;
  onChangeNote: (v: string) => void;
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

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-sb-mute">ชื่อลูกค้า *</span>
          <input
            value={customerName}
            onChange={(e) => onChangeCustomerName(e.target.value)}
            placeholder="เช่น คุณแหม่ม"
            className="sb-input text-xs"
          />
        </label>
        <label className="space-y-1">
          <span className="text-sb-mute">เบอร์โทรลูกค้า</span>
          <input
            value={customerPhone}
            onChange={(e) => onChangeCustomerPhone(e.target.value)}
            placeholder="08x-xxx-xxxx"
            className="sb-input text-xs"
          />
        </label>
      </div>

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

      <div className="flex items-center gap-3 pt-1">
        <label className="inline-flex items-center gap-1 cursor-pointer">
          <input
            type="radio"
            checked={customerType === "INDIVIDUAL"}
            onChange={() => onChangeCustomerType("INDIVIDUAL")}
          />
          <span>บุคคลธรรมดา</span>
        </label>
        <label className="inline-flex items-center gap-1 cursor-pointer text-sb-pink2">
          <input
            type="radio"
            checked={customerType === "CORPORATE"}
            onChange={() => onChangeCustomerType("CORPORATE")}
          />
          <span>นิติบุคคล (VAT 7%)</span>
        </label>
      </div>

      {customerType === "CORPORATE" && (
        <input
          value={taxCompanyName}
          onChange={(e) => onChangeTaxCompanyName(e.target.value)}
          placeholder="ชื่อบริษัทออกใบกำกับภาษี *"
          className="sb-input text-xs"
        />
      )}

      <label className="block space-y-1">
        <span className="text-sb-mute">หมายเหตุ PO</span>
        <textarea
          rows={2}
          value={note}
          onChange={(e) => onChangeNote(e.target.value)}
          className="sb-input text-xs"
        />
      </label>
    </div>
  );
}
