"use client";

import { useMemo, useState } from "react";
import { BookOpen, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  VOICE_KM_CATEGORIES,
  VOICE_KM_CATEGORY_LABELS,
  type UpsertVoiceKmEntryInput,
  type VoiceKmCategory,
  type VoiceKmEntryDto,
} from "@/schemas/voice-km.schema";
import { VoiceKmFormModal } from "./VoiceKmFormModal";

export function VoiceKmManager({
  initialEntries,
  publishedGuidesCount,
  activePromotionsCount,
  onNotify,
}: {
  initialEntries: VoiceKmEntryDto[];
  publishedGuidesCount: number;
  activePromotionsCount: number;
  onNotify: (msg: string | null) => void;
}) {
  const [entries, setEntries] = useState<VoiceKmEntryDto[]>(initialEntries);
  const [categoryFilter, setCategoryFilter] = useState<VoiceKmCategory | "ALL">("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VoiceKmEntryDto | null>(null);
  const [seeding, setSeeding] = useState(false);

  const filtered = useMemo(
    () => entries.filter((e) => categoryFilter === "ALL" || e.category === categoryFilter),
    [entries, categoryFilter]
  );

  async function handleSeedStarters() {
    setSeeding(true);
    onNotify(null);
    try {
      const res = await fetch("/api/admin/voice-km/entries", { method: "PUT" });
      const json = (await res.json()) as { createdCount?: number; entries?: VoiceKmEntryDto[]; error?: string };
      if (!res.ok || !json.entries) {
        onNotify(json.error ?? "โหลด FAQ เริ่มต้นไม่สำเร็จ");
        return;
      }
      setEntries(json.entries);
      onNotify(
        json.createdCount && json.createdCount > 0
          ? `เพิ่ม FAQ เริ่มต้น ${json.createdCount} รายการเรียบร้อยแล้ว`
          : "มี FAQ เริ่มต้นครบทุกรายการแล้วค่ะ"
      );
    } catch {
      onNotify("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ");
    } finally {
      setSeeding(false);
    }
  }

  async function handleSave(payload: UpsertVoiceKmEntryInput) {
    const url = editing
      ? `/api/admin/voice-km/entries/${encodeURIComponent(editing.id)}`
      : "/api/admin/voice-km/entries";
    const res = await fetch(url, {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { entry?: VoiceKmEntryDto; error?: string };
    if (!res.ok || !json.entry) {
      onNotify(json.error ?? "บันทึกรายการไม่สำเร็จ");
      return;
    }
    const saved = json.entry;
    setEntries((prev) => (editing ? prev.map((e) => (e.id === saved.id ? saved : e)) : [...prev, saved]));
    setModalOpen(false);
    setEditing(null);
    onNotify(editing ? "อัปเดตรายการ Voice KM แล้ว" : "เพิ่มรายการ Voice KM แล้ว");
  }

  async function handleDelete(entry: VoiceKmEntryDto) {
    if (!window.confirm(`ต้องการลบ "${entry.question}" ใช่ไหม?`)) return;
    const res = await fetch(`/api/admin/voice-km/entries/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
    if (!res.ok) {
      onNotify("ลบรายการไม่สำเร็จ");
      return;
    }
    setEntries((prev) => prev.filter((e) => e.id !== entry.id));
    onNotify(`ลบ "${entry.question}" เรียบร้อยแล้ว`);
  }

  const pillClass = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-xs font-semibold border ${
      active
        ? "bg-sb-pink text-[#1a1205] border-sb-pink"
        : "bg-sb-panel border-sb-line text-sb-mute hover:text-sb-ink"
    }`;

  return (
    <div className="space-y-4">
      <div className="sb-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-sb-mute">
          <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            เชื่อมโปรโมชันที่กำลังใช้งาน <strong className="text-amber-300">{activePromotionsCount}</strong> แคมเปญ
            และคู่มือการปรุงที่เผยแพร่แล้ว <strong className="text-sb-ink">{publishedGuidesCount}</strong> เรื่อง
            เข้า <code className="text-sb-pink2">search_voice_km</code> อัตโนมัติ
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={seeding} onClick={handleSeedStarters} className="sb-btn-dark px-3.5 py-2 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{seeding ? "กำลังโหลด..." : "โหลด FAQ เริ่มต้น"}</span>
          </button>
          <button type="button" onClick={() => { setEditing(null); setModalOpen(true); }} className="sb-btn px-3.5 py-2 text-xs font-bold">
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่ม Voice KM</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setCategoryFilter("ALL")} className={pillClass(categoryFilter === "ALL")}>
          ทั้งหมด ({entries.length})
        </button>
        {VOICE_KM_CATEGORIES.map((c) => (
          <button key={c} type="button" onClick={() => setCategoryFilter(c)} className={pillClass(categoryFilter === c)}>
            {VOICE_KM_CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((entry) => (
          <div
            key={entry.id}
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
              entry.isActive ? "bg-sb-panel border-sb-line" : "bg-sb-bgDeep/60 border-sb-line/60 opacity-70"
            }`}
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sb-panel2 text-sb-pink2">
                  {VOICE_KM_CATEGORY_LABELS[entry.category]}
                </span>
                {!entry.isActive && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] bg-rose-500/20 text-rose-300">ปิดใช้งาน</span>
                )}
                <h3 className="font-semibold text-sm text-sb-ink">{entry.question}</h3>
              </div>
              <p className="text-sm text-sb-ink/90 leading-relaxed">{entry.spokenAnswer}</p>
              {entry.keywords.length > 0 && (
                <p className="text-[11px] text-sb-mute">คีย์เวิร์ด: {entry.keywords.join(", ")}</p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button type="button" onClick={() => { setEditing(entry); setModalOpen(true); }} className="p-2 rounded-lg bg-sb-panel2 hover:bg-sb-line text-sb-ink" aria-label="แก้ไข">
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => handleDelete(entry)} className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300" aria-label="ลบ">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="sb-panel p-8 text-center text-sm text-sb-mute">
            ยังไม่มีรายการ Voice KM ในหมวดนี้ — กด &ldquo;โหลด FAQ เริ่มต้น&rdquo; หรือ &ldquo;เพิ่ม Voice KM&rdquo; ได้เลยครับ
          </div>
        )}
      </div>

      {modalOpen && (
        <VoiceKmFormModal
          editing={editing}
          onClose={() => { setModalOpen(false); setEditing(null); }}
          onSubmit={handleSave}
        />
      )}
    </div>
  );
}
