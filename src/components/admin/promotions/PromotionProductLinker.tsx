"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Search, Tag } from "lucide-react";
import { formatBaht } from "@/lib/format";
import {
  extractProductCategories,
  PromotionCategoryFilter,
} from "./PromotionCategoryFilter";
import {
  PromotionProductChecklist,
  type ProductPromoSummary,
} from "./PromotionProductChecklist";

export type { ProductPromoSummary };

interface PromotionProductLinkerProps {
  products: readonly ProductPromoSummary[];
}

export function PromotionProductLinker({ products }: PromotionProductLinkerProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [promoPrice, setPromoPrice] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const categories = useMemo(() => extractProductCategories(products), [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryId !== "ALL" && p.categoryId !== categoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [products, categoryId, query]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((p) => selectedIds.includes(p.id));

  const toggle = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const toggleFilteredGroup = () => {
    const filteredIds = filtered.map((p) => p.id);
    if (allFilteredSelected) {
      const removeSet = new Set(filteredIds);
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  async function applyPrice(clear: boolean) {
    setNotice(null);
    if (selectedIds.length === 0) {
      return setNotice({ kind: "err", text: "กรุณาเลือกสินค้าอย่างน้อย 1 รายการ" });
    }
    const parsedPrice = Number.parseInt(promoPrice.trim(), 10);
    if (
      !clear &&
      (!/^\d+$/.test(promoPrice.trim()) || !Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
      return setNotice({
        kind: "err",
        text: "กรุณากรอกราคาพิเศษเป็นจำนวนเต็มไม่มีทศนิยม (เช่น 49)",
      });
    }
    try {
      setSaving(true);
      const res = await fetch("/api/admin/promotions/apply-price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productIds: selectedIds,
          promotionPriceBaht: clear ? null : parsedPrice,
          promotionStart: clear ? null : startDate || null,
          promotionEnd: clear ? null : endDate || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        updatedCount?: number;
      };
      if (!res.ok) {
        return setNotice({ kind: "err", text: data.error || "อัปเดตราคาพิเศษไม่สำเร็จ" });
      }
      setNotice({
        kind: "ok",
        text: clear
          ? `ยกเลิกราคาพิเศษ ${data.updatedCount ?? selectedIds.length} รายการแล้ว`
          : `ตั้งราคาพิเศษ ${formatBaht(parsedPrice)} ให้ ${data.updatedCount ?? selectedIds.length} รายการเรียบร้อย`,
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
          เลือกสินค้าหรือกลุ่มสินค้าที่ต้องการลดราคา แล้วกำหนดราคาพิเศษ (จำนวนเต็มบาท ไม่มีทศนิยม) และช่วงวันที่
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-sb-panel2/60 p-3.5 rounded-xl border border-sb-line">
        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">ราคาพิเศษ (บาท จำนวนเต็ม)</label>
          <input
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            value={promoPrice}
            onChange={(e) => setPromoPrice(e.target.value.replace(/[^\d]/g, ""))}
            className="sb-input text-sm"
            placeholder="เช่น 49"
          />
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

      <PromotionCategoryFilter
        categories={categories}
        selectedCategoryId={categoryId}
        totalCount={products.length}
        onSelectCategory={setCategoryId}
        bulkActionLabel={
          filtered.length > 0
            ? allFilteredSelected
              ? `ยกเลิกเลือกที่แสดง (${filtered.length})`
              : `เลือกทั้งหมดที่แสดง (${filtered.length})`
            : undefined
        }
        onBulkAction={toggleFilteredGroup}
        bulkActionDisabled={filtered.length === 0}
      />

      <div className="relative">
        <Search className="w-4 h-4 text-sb-mute absolute left-3 top-3" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ค้นหาชื่อสินค้า, SKU หรือกลุ่มสินค้า..."
          className="sb-input pl-9 text-sm"
        />
      </div>

      <PromotionProductChecklist
        products={filtered}
        selectedIds={selectedIds}
        onToggle={toggle}
      />

      {notice && (
        <p className={`text-xs rounded-xl px-3.5 py-2 border ${notice.kind === "ok" ? "bg-sb-ok/15 border-sb-ok/40 text-sb-ok" : "bg-red-950/60 border-red-800/60 text-red-300"}`}>
          {notice.text}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-xs text-sb-mute">
          เลือกแล้ว {selectedIds.length} รายการ (แสดง {filtered.length} จาก {products.length} รายการ)
        </span>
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
