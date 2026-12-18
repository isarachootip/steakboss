"use client";

export interface PromotionBasicValues {
  bannerTitle: string;
  badgeText: string;
  title: string;
  subtitle: string;
  description: string;
}

interface PromotionBasicFieldsProps {
  values: PromotionBasicValues;
  onPatch: (patch: Partial<PromotionBasicValues>) => void;
}

export function PromotionBasicFields({
  values,
  onPatch,
}: PromotionBasicFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            แถบหัวด้านบน (Top Banner)
          </label>
          <input
            type="text"
            className="sb-input text-sm"
            value={values.bannerTitle}
            onChange={(e) => onPatch({ bannerTitle: e.target.value })}
            placeholder="สั่งสเต๊กแช่แข็งราคาพิเศษ"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            ป้ายแดง (Badge)
          </label>
          <input
            type="text"
            className="sb-input text-sm"
            value={values.badgeText}
            onChange={(e) => onPatch({ badgeText: e.target.value })}
            placeholder="โปรโมชันพิเศษ!"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            หัวข้อแคมเปญหลัก (Title) *
          </label>
          <input
            type="text"
            required
            className="sb-input text-sm"
            value={values.title}
            onChange={(e) => onPatch({ title: e.target.value })}
            placeholder="โปรพิเศษเฉพาะเมนูเด็ดประจำเดือน!"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">
            คำโปรยรอง (Subtitle)
          </label>
          <input
            type="text"
            className="sb-input text-sm"
            value={values.subtitle}
            onChange={(e) => onPatch({ subtitle: e.target.value })}
            placeholder="ลดพิเศษเฉพาะช่วงเทศกาล ส่งรถเย็นทั่วประเทศ"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-sb-mute mb-1">
          รายละเอียดแคมเปญ (Description)
        </label>
        <textarea
          className="sb-input text-sm"
          rows={2}
          value={values.description}
          onChange={(e) => onPatch({ description: e.target.value })}
          placeholder="เช่น สเต๊กหมักพริกไทยดำพร้อมย่าง แช่แข็ง -18°C"
        />
      </div>
    </>
  );
}
