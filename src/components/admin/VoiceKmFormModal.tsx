"use client";

import { useState } from "react";
import { X } from "lucide-react";
import {
  VOICE_KM_CATEGORIES,
  VOICE_KM_CATEGORY_LABELS,
  type UpsertVoiceKmEntryInput,
  type VoiceKmCategory,
  type VoiceKmEntryDto,
} from "@/schemas/voice-km.schema";

export function VoiceKmFormModal({
  editing,
  onClose,
  onSubmit,
}: {
  editing: VoiceKmEntryDto | null;
  onClose: () => void;
  onSubmit: (payload: UpsertVoiceKmEntryInput) => Promise<void>;
}) {
  const [category, setCategory] = useState<VoiceKmCategory>(editing?.category ?? "GENERAL");
  const [question, setQuestion] = useState(editing?.question ?? "");
  const [keywordsText, setKeywordsText] = useState((editing?.keywords ?? []).join(", "));
  const [spokenAnswer, setSpokenAnswer] = useState(editing?.spokenAnswer ?? "");
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [sortOrder, setSortOrder] = useState(editing?.sortOrder ?? 100);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const keywords = keywordsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await onSubmit({
        category,
        question: question.trim(),
        keywords,
        spokenAnswer: spokenAnswer.trim(),
        isActive,
        sortOrder,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl bg-sb-panel border border-sb-line p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-lg">
            {editing ? "แก้ไขรายการ Voice KM" : "เพิ่มรายการ Voice KM ใหม่"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-sb-mute hover:text-sb-ink hover:bg-sb-panel2"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-sb-mute">หมวดหมู่</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as VoiceKmCategory)}
              className="sb-input w-full text-sm py-2"
            >
              {VOICE_KM_CATEGORIES.map((c) => (
                <option key={c} value={c}>{VOICE_KM_CATEGORY_LABELS[c]}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-sb-mute">ลำดับการเรียง</span>
            <input
              type="number"
              min={0}
              max={9999}
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
              className="sb-input w-full text-sm py-2"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs text-sb-mute">หัวข้อ / คำถามที่ลูกค้ามักถาม</span>
          <input
            type="text"
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="เช่น เก็บในช่องฟรีซได้กี่เดือน?"
            className="sb-input w-full text-sm py-2"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs text-sb-mute">คีย์เวิร์ดค้นหา (คั่นด้วย ,)</span>
          <input
            type="text"
            value={keywordsText}
            onChange={(e) => setKeywordsText(e.target.value)}
            placeholder="ช่องฟรีซ, แช่แข็ง, อยู่ได้กี่วัน, หมดอายุ"
            className="sb-input w-full text-sm py-2"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs text-sb-mute">คำตอบสั้นสำหรับน้อง Jessy พูด (แนะนำ 1–2 ประโยค)</span>
          <textarea
            required
            rows={3}
            value={spokenAnswer}
            onChange={(e) => setSpokenAnswer(e.target.value)}
            placeholder="สเต๊กแช่แข็งซีลสุญญากาศเก็บในช่องฟรีซ -18 องศาได้นาน 6 เดือนถึง 1 ปีค่ะ"
            className="sb-input w-full text-sm py-2"
          />
        </label>

        <label className="inline-flex items-center gap-2 text-xs text-sb-ink cursor-pointer">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="rounded border-sb-line"
          />
          <span>เปิดใช้งานในระบบ Voice</span>
        </label>

        <div className="flex justify-end gap-2 pt-2 border-t border-sb-line">
          <button type="button" onClick={onClose} className="sb-btn-dark px-4 py-2 text-xs">
            ยกเลิก
          </button>
          <button type="submit" disabled={saving} className="sb-btn px-4 py-2 text-xs font-bold">
            {saving ? "กำลังบันทึก..." : "บันทึก"}
          </button>
        </div>
      </form>
    </div>
  );
}
