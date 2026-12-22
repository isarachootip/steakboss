"use client";

import { useMemo, useState } from "react";
import { Search, Sparkles } from "lucide-react";
import type { VoiceMenuMaskAdminRow } from "@/schemas/voice-km.schema";
import { VoiceMenuMaskRow } from "./VoiceMenuMaskRow";

type MaskFilterMode = "ALL" | "IN_VOICE" | "PROMO" | "UNSAVED" | "PINNED" | "HIDDEN";

export function VoiceMenuMaskManager({
  initialMasks,
  activePromotionsCount,
  onNotify,
}: {
  initialMasks: VoiceMenuMaskAdminRow[];
  activePromotionsCount: number;
  onNotify: (msg: string | null) => void;
}) {
  const [masks, setMasks] = useState<VoiceMenuMaskAdminRow[]>(initialMasks);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const [filterMode, setFilterMode] = useState<MaskFilterMode>("ALL");
  const [prefilling, setPrefilling] = useState(false);

  const categories = useMemo(
    () => Array.from(new Set(masks.map((m) => m.categoryName))).sort(),
    [masks]
  );

  const inVoiceCount = useMemo(
    () => masks.filter((m) => m.isVisible && (m.isOnPromotion || m.hasCustomMask)).length,
    [masks]
  );
  const promoItemCount = useMemo(
    () => masks.filter((m) => m.isVisible && m.isOnPromotion).length,
    [masks]
  );
  const savedMaskCount = useMemo(
    () => masks.filter((m) => m.isVisible && m.hasCustomMask).length,
    [masks]
  );
  const pinnedCount = useMemo(() => masks.filter((m) => m.isVisible && m.isPinned).length, [masks]);
  const hiddenCount = useMemo(() => masks.filter((m) => !m.isVisible).length, [masks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return masks.filter((m) => {
      if (category !== "ALL" && m.categoryName !== category) return false;
      if (filterMode === "IN_VOICE" && !(m.isVisible && (m.isOnPromotion || m.hasCustomMask))) return false;
      if (filterMode === "PROMO" && !m.isOnPromotion) return false;
      if (filterMode === "UNSAVED" && (m.hasCustomMask || m.isOnPromotion)) return false;
      if (filterMode === "PINNED" && !m.isPinned) return false;
      if (filterMode === "HIDDEN" && m.isVisible) return false;
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        m.voiceName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.promoCampaignTitles.some((t) => t.toLowerCase().includes(q)) ||
        m.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [masks, query, category, filterMode]);

  async function handleAutoPrefill() {
    setPrefilling(true);
    onNotify(null);
    try {
      const res = await fetch("/api/admin/voice-km/masks", { method: "POST" });
      const json = (await res.json()) as {
        createdCount?: number;
        masks?: VoiceMenuMaskAdminRow[];
        error?: string;
      };
      if (!res.ok || !json.masks) {
        onNotify(json.error ?? "สร้าง Mask เบื้องต้นไม่สำเร็จ");
        return;
      }
      setMasks(json.masks);
      onNotify(
        json.createdCount && json.createdCount > 0
          ? `สร้าง Voice Mask เบื้องต้นเพิ่ม ${json.createdCount} เมนูเรียบร้อยแล้ว (ของเดิมที่ตั้งไว้ไม่ถูกทับ)`
          : "ทุกเมนูที่เปิดขายมี Voice Mask ครบแล้วค่ะ"
      );
    } catch {
      onNotify("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ");
    } finally {
      setPrefilling(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="sb-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold">
            Voicebot อ่านอยู่: {inVoiceCount}/{masks.length} เมนู
          </span>
          <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 font-semibold">
            โปรโมชัน: {activePromotionsCount} แคมเปญ ({promoItemCount} เมนู)
          </span>
          <span className="px-2.5 py-1 rounded-full bg-sb-panel2 text-sb-ink font-semibold">
            บันทึก KM แล้ว: {savedMaskCount}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-sb-pink/15 text-sb-pink2 font-semibold">
            ปักหมุด: {pinnedCount}/12
          </span>
          <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 font-semibold">
            ซ่อน: {hiddenCount}
          </span>
        </div>

        <button
          type="button"
          disabled={prefilling}
          onClick={handleAutoPrefill}
          className="sb-btn px-4 py-2 text-xs font-bold"
        >
          <Sparkles className="w-4 h-4" />
          <span>{prefilling ? "กำลังสร้าง Mask..." : "Auto-Generate Mask เบื้องต้น"}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-sb-mute absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อเมนู, SKU, ชื่อเสียง หรือคำพ้อง..."
            className="sb-input w-full pl-9 text-sm py-2"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="sb-input text-sm py-2"
        >
          <option value="ALL">ทุกหมวดหมู่</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        <select
          value={filterMode}
          onChange={(e) => setFilterMode(e.target.value as MaskFilterMode)}
          className="sb-input text-sm py-2"
        >
          <option value="ALL">ทุกสถานะ</option>
          <option value="IN_VOICE">เฉพาะที่เข้า Voicebot (โปร + KM)</option>
          <option value="PROMO">เฉพาะสินค้าโปรโมชัน</option>
          <option value="UNSAVED">ยังไม่บันทึก KM (ไม่เข้า Voicebot)</option>
          <option value="PINNED">เฉพาะที่ปักหมุด</option>
          <option value="HIDDEN">เฉพาะที่ซ่อน</option>
        </select>
      </div>

      <div className="space-y-3">
        {filtered.map((row) => (
          <VoiceMenuMaskRow
            key={`${row.productId}-${row.updatedAt ?? "init"}`}
            row={row}
            onSaved={(updated) => {
              setMasks((prev) => prev.map((m) => (m.productId === updated.productId ? updated : m)));
              onNotify(`บันทึก Voice Mask ของ "${updated.voiceName || updated.productName}" เรียบร้อยแล้ว`);
            }}
            onError={(msg) => onNotify(msg)}
          />
        ))}
        {filtered.length === 0 && (
          <div className="sb-panel p-8 text-center text-sm text-sb-mute">
            ไม่พบสินค้าตามเงื่อนไขที่ค้นหา
          </div>
        )}
      </div>
    </div>
  );
}
