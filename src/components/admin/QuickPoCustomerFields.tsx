"use client";

import type { QuickPoCustomerForm } from "./quick-po-draft-types";

export function QuickPoCustomerFields({
  form,
  onChange,
}: {
  form: QuickPoCustomerForm;
  onChange: (patch: Partial<QuickPoCustomerForm>) => void;
}) {
  return (
    <div className="border-t border-sb-line pt-3.5 space-y-3 text-xs">
      <p className="font-display font-bold text-sm text-sb-ink">
        ข้อมูลลูกค้าและกำหนดส่งโรงงาน
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className="space-y-1">
          <span className="text-sb-mute font-semibold">ชื่อลูกค้า *</span>
          <input
            required
            value={form.customerName}
            onChange={(e) => onChange({ customerName: e.target.value })}
            placeholder="เช่น คุณสมชาย / ร้าน..."
            className="sb-input text-sm"
          />
        </label>
        <label className="space-y-1">
          <span className="text-sb-mute font-semibold">เบอร์โทรลูกค้า</span>
          <input
            type="tel"
            inputMode="tel"
            value={form.customerPhone}
            onChange={(e) => onChange({ customerPhone: e.target.value })}
            placeholder="08x-xxx-xxxx"
            className="sb-input text-sm"
          />
        </label>
        <label className="space-y-1">
          <span className="text-sb-mute font-semibold">ส่งขอราคาที่ *</span>
          <input
            required
            value={form.supplierName}
            onChange={(e) => onChange({ supplierName: e.target.value })}
            placeholder="บริษัท SteakBoss"
            className="sb-input text-sm"
          />
        </label>
        <label className="space-y-1">
          <span className="text-sb-mute font-semibold">วันที่ต้องการรับของ *</span>
          <input
            required
            type="date"
            value={form.expectedDate}
            onChange={(e) => onChange({ expectedDate: e.target.value })}
            className="sb-input text-sm"
          />
        </label>
      </div>

      <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <span className="text-sb-mute">ประเภทลูกค้า:</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer py-1">
            <input
              type="radio"
              checked={form.customerType === "INDIVIDUAL"}
              onChange={() => onChange({ customerType: "INDIVIDUAL" })}
              className="w-4 h-4 accent-sb-pink"
            />
            <span>บุคคลธรรมดา (ไม่มี VAT)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-sb-pink2 py-1">
            <input
              type="radio"
              checked={form.customerType === "CORPORATE"}
              onChange={() => onChange({ customerType: "CORPORATE" })}
              className="w-4 h-4 accent-sb-pink"
            />
            <span>นิติบุคคล (VAT 7%)</span>
          </label>
        </div>

        {form.customerType === "CORPORATE" && (
          <div className="space-y-2 pt-1">
            <input
              required
              value={form.taxCompanyName}
              onChange={(e) => onChange({ taxCompanyName: e.target.value })}
              placeholder="ชื่อบริษัทสำหรับออกใบกำกับภาษี *"
              className="sb-input text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                inputMode="numeric"
                value={form.taxId}
                onChange={(e) => onChange({ taxId: e.target.value })}
                placeholder="เลขประจำตัวผู้เสียภาษี 13 หลัก"
                className="sb-input text-sm"
              />
              <input
                value={form.taxAddress}
                onChange={(e) => onChange({ taxAddress: e.target.value })}
                placeholder="ที่อยู่ออกใบกำกับภาษี"
                className="sb-input text-sm"
              />
            </div>
          </div>
        )}
      </div>

      <input
        value={form.note}
        onChange={(e) => onChange({ note: e.target.value })}
        placeholder="หมายเหตุเพิ่มเติมถึงโรงงาน SteakBoss (ไม่บังคับ)"
        className="sb-input text-sm"
      />
    </div>
  );
}
