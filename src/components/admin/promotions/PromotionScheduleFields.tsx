"use client";

export interface PromotionCtaScheduleValues {
  footerText: string;
  lineOrderUrl: string;
  actionLabel: string;
  actionUrl: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  sortOrder: number;
}

interface PromotionScheduleFieldsProps {
  values: PromotionCtaScheduleValues;
  defaultLineUrl: string;
  onPatch: (patch: Partial<PromotionCtaScheduleValues>) => void;
}

export function PromotionScheduleFields({
  values,
  defaultLineUrl,
  onPatch,
}: PromotionScheduleFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            แถบข้อความด้านล่าง (Footer Bar)
          </label>
          <input
            type="text"
            className="sb-input text-sm"
            value={values.footerText}
            onChange={(e) => onPatch({ footerText: e.target.value })}
            placeholder="ส่งรถเย็นทั่วประเทศ -18°C สั่งเลยวันนี้!"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            ลิงก์สั่งผ่าน LINE (LINE CTA)
          </label>
          <input
            type="text"
            className="sb-input text-sm"
            value={values.lineOrderUrl}
            onChange={(e) => onPatch({ lineOrderUrl: e.target.value })}
            placeholder={defaultLineUrl}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            ข้อความปุ่ม (LINE Image Carousel ≤ 12 ตัวอักษร)
          </label>
          <input
            type="text"
            className="sb-input text-sm"
            value={values.actionLabel}
            onChange={(e) => onPatch({ actionLabel: e.target.value })}
            placeholder="ดูโปรโมชัน"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            ลิงก์ปลายทางกำหนดเอง (เว้นว่าง = หน้า Campaign นี้)
          </label>
          <input
            type="text"
            className="sb-input text-sm"
            value={values.actionUrl}
            onChange={(e) => onPatch({ actionUrl: e.target.value })}
            placeholder="เว้นว่างเพื่อใช้ /promotions/[id] อัตโนมัติ"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            วันที่เริ่ม
          </label>
          <input
            type="date"
            className="sb-input text-sm"
            value={values.startDate}
            onChange={(e) => onPatch({ startDate: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            วันสิ้นสุด
          </label>
          <input
            type="date"
            className="sb-input text-sm"
            value={values.endDate}
            onChange={(e) => onPatch({ endDate: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            ลำดับแสดงผล (Sort Order)
          </label>
          <input
            type="number"
            className="sb-input text-sm"
            value={values.sortOrder}
            onChange={(e) =>
              onPatch({ sortOrder: Number.parseInt(e.target.value, 10) || 0 })
            }
          />
        </div>
      </div>

      <div className="pt-1">
        <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={values.isActive}
            onChange={(e) => onPatch({ isActive: e.target.checked })}
            className="accent-sb-gold w-4 h-4"
          />
          เปิดใช้งาน (Active)
        </label>
      </div>
    </>
  );
}
