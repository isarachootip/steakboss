"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Search, Tag } from "lucide-react";
import { formatBaht } from "@/lib/format";

export interface ProductPromoSummary {
  id: string;
  sku: string;
  name: string;
  priceBaht: number;
  promotionPriceBaht: number | null;
  promotionStart: string | null;
  promotionEnd: string | null;
}

interface PromotionProductLinkerProps {
  products: readonly ProductPromoSummary[];
}

function formatThaiDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("th-TH", { day: "numeric", month: "short" });
}

export function PromotionProductLinker({ products }: PromotionProductLinkerProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [promoPrice, setPromoPrice] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? products.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      : products;
  }, [products, query]);

  const toggle = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  async function applyPrice(clear: boolean) {
    setNotice(null);
    if (selectedIds.length === 0) return setNotice({ kind: "err", text: "กรุณาเลือกสินค้าอย่างน้อย 1 รายการ" });
    if (!clear && (!promoPrice.trim() || Number(promoPrice) < 0)) {
      return setNotice({ kind: "err", text: "กรุณากรอกราคาพิเศษที่ถูกต้อง (เช่น 49)" });
    }
    try {
      setSaving(true);
      const res = await fetch("/api/admin/promotions/apply-price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productIds: selectedIds,
          promotionPriceBaht: clear ? null : Number(promoPrice),
          promotionStart: clear ? null : startDate || null,
          promotionEnd: clear ? null : endDate || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; updatedCount?: number };
      if (!res.ok) return setNotice({ kind: "err", text: data.error || "อัปเดตราคาพิเศษไม่สำเร็จ" });
      setNotice({
        kind: "ok",
        text: clear
          ? `ยกเลิกราคาพิเศษ ${data.updatedCount ?? selectedIds.length} รายการแล้ว`
          : `ตั้งราคาพิเศษ ${formatBaht(Number(promoPrice))} ให้ ${data.updatedCount ?? selectedIds.length} รายการเรียบร้อย`,
      });
      setSelectedIds([]);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="sb-panel border-sb-gold/40 space-y-4">
      <div>
        <h2 className="font-display text-base font-bold flex items-center gap-2">
          <Tag className="w-4 h-4 text-sb-orange" />
          ตั้งราคาพิเศษให้สินค้าที่เข้าร่วม (มีผลทั้งหน้าร้าน + ตะกร้า + LINE OA)
        </h2>
        <p className="text-xs text-sb-mute mt-0.5">
          เลือกสินค้าที่ต้องการลดราคา แล้วกำหนดราคาพิเศษและช่วงวันที่ เมื่อพ้นวันสิ้นสุดระบบจะกลับเป็นราคาปกติอัตโนมัติ
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-sb-panel2/60 p-3.5 rounded-xl border border-sb-line">
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">ราคาพิเศษ (บาท)</label>
          <input type="number" min="0" step="any" value={promoPrice} onChange={(e) => setPromoPrice(e.target.value)} className="sb-input text-sm" placeholder="เช่น 49" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">วันเริ่ม</label>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="sb-input text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">วันสิ้นสุด</label>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="sb-input text-sm" />
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-sb-mute absolute left-3 top-3" />
        <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ค้นหาชื่อสินค้าหรือ SKU..." className="sb-input pl-9 text-sm" />
      </div>

      <div className="max-h-60 overflow-y-auto border border-sb-line rounded-xl divide-y divide-sb-line/60">
        {filtered.map((p) => {
          const checked = selectedIds.includes(p.id);
          return (
            <label
              key={p.id}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm cursor-pointer hover:bg-sb-panel2/60 ${checked ? "bg-sb-gold/10" : ""}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <input type="checkbox" checked={checked} onChange={() => toggle(p.id)} className="accent-sb-gold" />
                <span className="font-medium text-sb-ink truncate">{p.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <span className="text-sb-mute">ปกติ {formatBaht(p.priceBaht)}</span>
                {p.promotionPriceBaht !== null && (
                  <span className="px-2 py-0.5 rounded-full bg-sb-orange/20 text-sb-orange font-bold">
                    โปร {formatBaht(p.promotionPriceBaht)}
                    {p.promotionStart || p.promotionEnd ? ` (${formatThaiDate(p.promotionStart)}–${formatThaiDate(p.promotionEnd)})` : ""}
                  </span>
                )}
              </div>
            </label>
          );
        })}
      </div>

      {notice && (
        <p className={`text-xs rounded-xl px-3.5 py-2 border ${notice.kind === "ok" ? "bg-sb-ok/15 border-sb-ok/40 text-sb-ok" : "bg-red-950/60 border-red-800/60 text-red-300"}`}>
          {notice.text}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-xs text-sb-mute">เลือกแล้ว {selectedIds.length} รายการ</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={saving || selectedIds.length === 0} onClick={() => applyPrice(true)} className="sb-btn-ghost min-h-[38px] text-xs">
            <RotateCcw className="w-3.5 h-3.5" /> ยกเลิกราคาพิเศษ
          </button>
          <button type="button" disabled={saving || selectedIds.length === 0} onClick={() => applyPrice(false)} className="sb-btn min-h-[38px] text-xs">
            <Tag className="w-3.5 h-3.5" /> {saving ? "กำลังบันทึก..." : "ตั้งราคาพิเศษให้สินค้าที่เลือก"}
          </button>
        </div>
      </div>
    </div>
  );
}
