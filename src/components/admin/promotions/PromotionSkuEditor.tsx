"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Search, Tag, Trash2 } from "lucide-react";
import { formatBaht } from "@/lib/format";

export interface SkuProductOption {
  id: string;
  sku: string;
  name: string;
  priceBaht: number;
  image: string;
}

export interface CampaignSkuRow {
  productId: string;
  promoPriceBaht: number;
}

interface PromotionSkuEditorProps {
  products: readonly SkuProductOption[];
  items: readonly CampaignSkuRow[];
  onChange: (next: CampaignSkuRow[]) => void;
}

export function PromotionSkuEditor({ products, items, onChange }: PromotionSkuEditorProps) {
  const [query, setQuery] = useState("");
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const selectedSet = useMemo(() => new Set(items.map((i) => i.productId)), [items]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => !selectedSet.has(p.id))
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 8);
  }, [products, selectedSet, query]);

  const addSku = (product: SkuProductOption) => {
    const suggested = Math.max(0, Math.round(product.priceBaht * 0.85));
    onChange([...items, { productId: product.id, promoPriceBaht: suggested }]);
  };

  const updatePrice = (productId: string, value: string) => {
    const num = Number(value);
    onChange(
      items.map((item) =>
        item.productId === productId
          ? { ...item, promoPriceBaht: Number.isFinite(num) && num >= 0 ? num : 0 }
          : item
      )
    );
  };

  const removeSku = (productId: string) => onChange(items.filter((i) => i.productId !== productId));

  const moveSku = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved!);
    onChange(copy);
  };

  return (
    <div className="rounded-2xl border border-sb-gold/40 bg-sb-panel2/50 p-4 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-sb-ink flex items-center gap-1.5">
          <Tag className="w-4 h-4 text-sb-gold" />
          รายการสินค้า (SKU) ที่ร่วมแคมเปญนี้ ({items.length} รายการ)
        </h3>
        <p className="text-xs text-sb-mute mt-0.5">
          สินค้าที่เพิ่มจะแสดงบนหน้า Campaign Landing Page พร้อมราคาขีดฆ่า และอัปเดตราคาพิเศษทั้งหน้าเว็บ + LINE OA อัตโนมัติ
        </p>
      </div>

      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((row, idx) => {
            const p = productMap.get(row.productId);
            if (!p) return null;
            return (
              <div key={row.productId} className="flex flex-wrap items-center justify-between gap-3 bg-sb-panel p-2.5 rounded-xl border border-sb-line">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-full bg-sb-gold text-[#1a1205] text-xs font-extrabold grid place-items-center shrink-0">
                    {idx + 1}
                  </span>
                  <img src={p.image} alt={p.name} className="w-10 h-10 rounded-lg object-cover bg-black shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-sb-ink truncate">{p.name}</div>
                    <div className="text-xs text-sb-mute">{p.sku} · ราคาปกติ {formatBaht(p.priceBaht)}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-sb-orange">ราคาโปร (฿)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={row.promoPriceBaht}
                    onChange={(e) => updatePrice(row.productId, e.target.value)}
                    className="w-24 rounded-lg border border-sb-orange/50 bg-[#0f0d0b] px-2.5 py-1.5 text-sm font-bold text-sb-orange text-right"
                  />
                  <button type="button" onClick={() => moveSku(idx, -1)} disabled={idx === 0} className="p-1 text-sb-mute hover:text-sb-ink disabled:opacity-30" title="เลื่อนขึ้น">
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => moveSku(idx, 1)} disabled={idx === items.length - 1} className="p-1 text-sb-mute hover:text-sb-ink disabled:opacity-30" title="เลื่อนลง">
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => removeSku(row.productId)} className="p-1 text-red-400 hover:text-red-300" title="ลบออก">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-sb-mute absolute left-3 top-3" />
          <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ค้นหาชื่อสินค้าหรือ SKU เพื่อเพิ่มเข้าแคมเปญ..." className="sb-input pl-9 text-sm" />
        </div>
        <div className="max-h-48 overflow-y-auto rounded-xl border border-sb-line bg-sb-panel divide-y divide-sb-line/60">
          {candidates.length === 0 ? (
            <div className="p-3 text-center text-xs text-sb-mute">ไม่พบสินค้าที่สามารถเพิ่มได้</div>
          ) : (
            candidates.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-3 py-2 hover:bg-sb-panel2/60">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img src={p.image} alt={p.name} className="w-8 h-8 rounded object-cover bg-black shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-sb-ink truncate">{p.name}</div>
                    <div className="text-[11px] text-sb-mute">{p.sku} · ปกติ {formatBaht(p.priceBaht)}</div>
                  </div>
                </div>
                <button type="button" onClick={() => addSku(p)} className="inline-flex items-center gap-1 rounded-lg bg-sb-gold/20 hover:bg-sb-gold/30 text-sb-gold2 border border-sb-gold/40 px-2.5 py-1 text-xs font-semibold shrink-0">
                  <Plus className="w-3.5 h-3.5" /> เพิ่ม SKU
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
