"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Tag } from "lucide-react";
import { formatBaht } from "@/lib/format";
import {
  extractProductCategories,
  PromotionCategoryFilter,
} from "./PromotionCategoryFilter";
import { PromotionSelectedSkuList } from "./PromotionSelectedSkuList";

export interface SkuProductOption {
  id: string;
  sku: string;
  name: string;
  priceBaht: number;
  image: string;
  categoryId: string;
  categoryName: string;
  categorySortOrder?: number;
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

function parseWholeBaht(raw: string): number {
  const digitsOnly = raw.replace(/[^\d]/g, "");
  if (!digitsOnly) return 0;
  const parsed = Number.parseInt(digitsOnly, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function PromotionSkuEditor({ products, items, onChange }: PromotionSkuEditorProps) {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("ALL");

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const selectedSet = useMemo(() => new Set(items.map((i) => i.productId)), [items]);

  const availableProducts = useMemo(
    () => products.filter((p) => !selectedSet.has(p.id)),
    [products, selectedSet]
  );

  const categories = useMemo(
    () => extractProductCategories(availableProducts),
    [availableProducts]
  );

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return availableProducts.filter((p) => {
      if (categoryId !== "ALL" && p.categoryId !== categoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [availableProducts, categoryId, query]);

  const addSku = (product: SkuProductOption) => {
    const suggested = Math.max(0, Math.round(product.priceBaht * 0.85));
    onChange([...items, { productId: product.id, promoPriceBaht: suggested }]);
  };

  const addAllCandidates = () => {
    if (candidates.length === 0) return;
    const additions = candidates.map((product) => ({
      productId: product.id,
      promoPriceBaht: Math.max(0, Math.round(product.priceBaht * 0.85)),
    }));
    onChange([...items, ...additions]);
  };

  const updatePrice = (productId: string, value: string) => {
    const wholeBaht = parseWholeBaht(value);
    onChange(
      items.map((item) =>
        item.productId === productId ? { ...item, promoPriceBaht: wholeBaht } : item
      )
    );
  };

  const removeSku = (productId: string) =>
    onChange(items.filter((i) => i.productId !== productId));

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
          สินค้าที่เพิ่มจะแสดงบนหน้า Campaign Landing Page พร้อมราคาขีดฆ่า และอัปเดตราคาพิเศษทั้งหน้าเว็บ + LINE OA อัตโนมัติ (ราคาจำนวนเต็มบาท ไม่มีทศนิยม)
        </p>
      </div>

      <PromotionSelectedSkuList
        items={items}
        productMap={productMap}
        onUpdatePrice={updatePrice}
        onMove={moveSku}
        onRemove={removeSku}
      />

      <div className="space-y-2.5">
        <PromotionCategoryFilter
          categories={categories}
          selectedCategoryId={categoryId}
          totalCount={availableProducts.length}
          onSelectCategory={setCategoryId}
          bulkActionLabel={
            categoryId !== "ALL" && candidates.length > 0
              ? `+ เพิ่มทั้งกลุ่ม (${candidates.length})`
              : undefined
          }
          onBulkAction={addAllCandidates}
          bulkActionDisabled={candidates.length === 0}
        />

        <div className="relative">
          <Search className="w-4 h-4 text-sb-mute absolute left-3 top-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อสินค้า, SKU หรือกลุ่มสินค้า เพื่อเพิ่มเข้าแคมเปญ..."
            className="sb-input pl-9 text-sm"
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-sb-mute px-1">
          <span>
            แสดง {candidates.length} จาก {availableProducts.length} รายการที่ยังไม่ได้เลือก
          </span>
        </div>

        <div className="max-h-72 overflow-y-auto rounded-xl border border-sb-line bg-sb-panel divide-y divide-sb-line/60">
          {candidates.length === 0 ? (
            <div className="p-3 text-center text-xs text-sb-mute">ไม่พบสินค้าที่สามารถเพิ่มได้</div>
          ) : (
            candidates.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-3 py-2 hover:bg-sb-panel2/60 gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img src={p.image} alt={p.name} className="w-8 h-8 rounded object-cover bg-black shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-sb-ink truncate">{p.name}</div>
                    <div className="text-[11px] text-sb-mute truncate">
                      {p.categoryName} · {p.sku} · ปกติ {formatBaht(Math.round(p.priceBaht))}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => addSku(p)}
                  className="inline-flex items-center gap-1 rounded-lg bg-sb-gold/20 hover:bg-sb-gold/30 text-sb-gold2 border border-sb-gold/40 px-2.5 py-1 text-xs font-semibold shrink-0"
                >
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
