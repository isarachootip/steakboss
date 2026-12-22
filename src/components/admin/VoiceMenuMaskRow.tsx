"use client";

import { useState } from "react";
import { Eye, EyeOff, Pin, Save } from "lucide-react";
import type { VoiceMenuMaskAdminRow } from "@/schemas/voice-km.schema";

export function VoiceMenuMaskRow({
  row,
  onSaved,
  onError,
}: {
  row: VoiceMenuMaskAdminRow;
  onSaved: (updated: VoiceMenuMaskAdminRow) => void;
  onError: (msg: string) => void;
}) {
  const [voiceName, setVoiceName] = useState(row.voiceName);
  const [aliasesText, setAliasesText] = useState(row.aliases.join(", "));
  const [voiceNote, setVoiceNote] = useState(row.voiceNote);
  const [isVisible, setIsVisible] = useState(row.isVisible);
  const [isPinned, setIsPinned] = useState(row.isPinned);
  const [saving, setSaving] = useState(false);

  const dirty =
    voiceName !== row.voiceName ||
    aliasesText !== row.aliases.join(", ") ||
    voiceNote !== row.voiceNote ||
    isVisible !== row.isVisible ||
    isPinned !== row.isPinned;
  const inVoice = isVisible && (row.isOnPromotion || row.hasCustomMask);
  const canSave = !saving && (dirty || !row.hasCustomMask);

  async function handleSave() {
    setSaving(true);
    try {
      const aliases = aliasesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/admin/voice-km/masks/${encodeURIComponent(row.productId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voiceName,
          aliases,
          voiceNote,
          isVisible,
          isPinned,
          sortOrder: row.sortOrder,
        }),
      });
      const json = (await res.json()) as { mask?: VoiceMenuMaskAdminRow; error?: string };
      if (!res.ok || !json.mask) {
        onError(json.error ?? "บันทึก Voice Mask ไม่สำเร็จ");
        return;
      }
      onSaved(json.mask);
    } catch {
      onError("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className={`rounded-2xl border p-4 space-y-3 transition ${
        !isVisible
          ? "bg-sb-bgDeep/60 border-sb-line/60 opacity-75"
          : isPinned
            ? "bg-sb-panel border-sb-pink/50"
            : "bg-sb-panel border-sb-line"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs px-2 py-0.5 rounded-full bg-sb-panel2 text-sb-mute font-mono">
              {row.categoryName}
            </span>
            <span className="font-semibold text-sm text-sb-ink truncate">{row.productName}</span>
            <span className="text-xs text-sb-pink2 font-bold">
              ฿{row.activePromoPriceBaht ?? row.priceBaht}
            </span>
            {row.isOnPromotion && (
              <span
                className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold"
                title={row.promoCampaignTitles.join(", ") || "ราคาโปรโมชัน"}
              >
                {row.promoCampaignTitles[0]
                  ? `โปร: ${row.promoCampaignTitles[0]}`
                  : "โปรโมชัน"}
              </span>
            )}
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                inVoice
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-sb-panel2 text-sb-mute"
              }`}
            >
              {inVoice ? "เข้า Voicebot" : "ยังไม่เข้า Voicebot"}
            </span>
          </div>
          <p className="text-[11px] text-sb-mute mt-0.5">
            SKU: {row.sku} · {row.weightGrams}g{" "}
            {row.hasCustomMask
              ? "· บันทึก KM แล้ว"
              : row.isOnPromotion
                ? "· เข้า Voicebot ผ่านโปรโมชัน"
                : "· ยังไม่บันทึก KM"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPinned((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition ${
              isPinned
                ? "bg-sb-pink/20 border-sb-pink text-sb-pink2"
                : "bg-sb-panel2 border-sb-line text-sb-mute hover:text-sb-ink"
            }`}
            title="ปักหมุดเข้า Slim Prompt (แนะนำสูงสุด 12 เมนู)"
          >
            <Pin className="w-3.5 h-3.5" />
            <span>{isPinned ? "ปักหมุดแล้ว" : "ปักหมุด"}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsVisible((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition ${
              isVisible
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : "bg-rose-500/15 border-rose-500/40 text-rose-300"
            }`}
          >
            {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{isVisible ? "แสดงใน Voice" : "ซ่อนจาก Voice"}</span>
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className="sb-btn px-3 py-1.5 text-xs disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "กำลังบันทึก..." : row.hasCustomMask ? "บันทึก" : "บันทึกเข้า Voice"}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <label className="block space-y-1">
          <span className="text-[11px] text-sb-mute">ชื่อเรียกสั้นสำหรับเสียง (Voice Name)</span>
          <input
            type="text"
            value={voiceName}
            onChange={(e) => setVoiceName(e.target.value)}
            placeholder="เช่น พอร์คชอปพรีเมียม"
            className="sb-input w-full text-xs py-2"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] text-sb-mute">คำพ้อง/คำที่ไมค์มักฟังเพี้ยน (คั่นด้วย ,)</span>
          <input
            type="text"
            value={aliasesText}
            onChange={(e) => setAliasesText(e.target.value)}
            placeholder="พ๊อคช๊อป, พร้อมช่อง, หมูติดกระดูก"
            className="sb-input w-full text-xs py-2"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] text-sb-mute">จุดเด่นสั้นสำหรับพูด (1 ประโยค)</span>
          <input
            type="text"
            value={voiceNote}
            onChange={(e) => setVoiceNote(e.target.value)}
            placeholder="เช่น เนื้อนุ่ม แถมซอสเกรวี่"
            className="sb-input w-full text-xs py-2"
          />
        </label>
      </div>
    </div>
  );
}
