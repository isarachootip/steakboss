"use client";

import { useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import {
  extractPoCategories,
  filterPoProducts,
} from "@/domain/po-product-search";
import {
  DEFAULT_QUICK_PO_UNIT,
  PO_UNIT_OPTIONS,
  type PoUnitOption,
} from "@/domain/quick-po";
import type { PoProductOption } from "./po-ui-helpers";

export interface KeyedSummaryBadge {
  qty: number;
  unitLabel: string;
}

export function QuickPoKeyPanel({
  productOptions,
  keyedByProductId,
  onAddCatalogProduct,
  onAddCustomItem,
}: {
  productOptions: PoProductOption[];
  keyedByProductId: ReadonlyMap<string, KeyedSummaryBadge>;
  onAddCatalogProduct: (product: PoProductOption, unit: PoUnitOption) => void;
  onAddCustomItem: (name: string, qty: number, unit: PoUnitOption) => void;
}) {
  const categories = useMemo(
    () => extractPoCategories(productOptions),
    [productOptions]
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [customName, setCustomName] = useState("");
  const [customQty, setCustomQty] = useState(1);
  const [customUnit, setCustomUnit] = useState<PoUnitOption>(DEFAULT_QUICK_PO_UNIT);
  const searchRef = useRef<HTMLInputElement>(null);

  const hasCategory = selectedCategoryId.length > 0;
  const visibleProducts = useMemo(
    () =>
      hasCategory
        ? filterPoProducts(productOptions, query, {
            categoryId: selectedCategoryId,
            limit: 60,
          })
        : [],
    [hasCategory, productOptions, query, selectedCategoryId]
  );

  function selectCategory(catId: string) {
    setSelectedCategoryId(catId);
    setQuery("");
    setTimeout(() => searchRef.current?.focus(), 0);
  }

  function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    const clean = customName.trim();
    if (!clean) return;
    onAddCustomItem(clean, Math.max(1, customQty), customUnit);
    setCustomName("");
    setCustomQty(1);
  }

  return (
    <section className="sb-panel space-y-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-sb-pink2">
          หน้าจอ Key สินค้า
        </p>
        <h2 className="font-display font-bold text-lg mt-0.5">
          1. เลือกหมวดหมู่ ➔ 2. ค้นหาและกดเพิ่มสินค้า
        </h2>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-sb-mute">
          หมวดหมู่สินค้า
          {!hasCategory && (
            <span className="text-sb-pink2 ml-1.5">(กรุณาเลือกหมวดหมู่ก่อน)</span>
          )}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => selectCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  active
                    ? "bg-sb-pink/20 border-sb-pink text-sb-pink2"
                    : "bg-sb-bgDeep border-sb-line text-sb-ink hover:border-sb-pink/50"
                }`}
              >
                {cat.name}{" "}
                <span className="text-[11px] opacity-75">({cat.count})</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => selectCategory("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              selectedCategoryId === "ALL"
                ? "bg-sb-pink/20 border-sb-pink text-sb-pink2"
                : "bg-sb-bgDeep border-sb-line text-sb-mute hover:text-sb-ink"
            }`}
          >
            ทุกหมวด ({productOptions.length})
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-sb-mute absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={searchRef}
          type="text"
          disabled={!hasCategory}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            hasCategory
              ? "พิมพ์ค้นหาชื่อสินค้า หรือรหัส SKU เช่น ริบอาย พริก, เนื้อ big..."
              : "เลือกหมวดหมู่ด้านบนก่อน เพื่อค้นหาสินค้า..."
          }
          className="sb-input text-sm pl-9 pr-8 w-full disabled:opacity-50"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sb-mute hover:text-sb-ink"
            aria-label="ล้างคำค้นหา"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-2 max-h-[420px] overflow-y-auto space-y-1.5">
        {!hasCategory ? (
          <p className="py-10 text-center text-sm text-sb-mute">
            กรุณาคลิกเลือกหมวดหมู่สินค้าด้านบน เพื่อแสดงรายการสินค้าสำหรับ Key
          </p>
        ) : visibleProducts.length === 0 ? (
          <p className="py-10 text-center text-sm text-sb-mute">
            ไม่พบสินค้าที่ตรงกับ &ldquo;{query.trim()}&rdquo; ในหมวดนี้
          </p>
        ) : (
          visibleProducts.map((prod) => {
            const keyed = keyedByProductId.get(prod.id);
            return (
              <div
                key={prod.id}
                className={`rounded-lg px-3 py-2.5 border flex flex-wrap items-center justify-between gap-2 transition ${
                  keyed
                    ? "bg-sb-panel border-sb-pink/50"
                    : "bg-sb-panel/50 border-sb-line/60 hover:border-sb-line"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-sb-pink2">
                      {prod.sku}
                    </span>
                    <span className="text-[11px] text-sb-mute">
                      สต็อก {prod.stockQty} ชิ้น
                    </span>
                    {prod.packSize && prod.packSize > 1 && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-sb-panel2 text-amber-300">
                        1 แพ็ค = {prod.packSize} ชิ้น
                      </span>
                    )}
                    {keyed && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-sb-pink/20 text-sb-pink2 font-bold">
                        ในยอดสั่ง: {keyed.qty} {keyed.unitLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-sb-ink mt-0.5 truncate">
                    {prod.name}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {PO_UNIT_OPTIONS.map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => onAddCatalogProduct(prod, unit)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1 transition ${
                        unit === "ชิ้น"
                          ? "bg-sb-panel2 border-sb-pink/50 text-sb-pink2 hover:bg-sb-pink/20"
                          : "bg-sb-panel2 border-amber-500/40 text-amber-300 hover:bg-amber-950/50"
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" /> {unit}
                    </button>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleAddCustom}
        className="rounded-xl bg-sb-bgDeep border border-dashed border-sb-line p-3 space-y-2"
      >
        <p className="text-xs font-semibold text-sb-pink2">
          + เพิ่มรายการพิมพ์เอง (สินค้าที่ไม่มีในระบบ)
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="พิมพ์ชื่อรายการสินค้า..."
            className="sb-input text-sm flex-1 min-w-[180px]"
          />
          <input
            type="number"
            min={1}
            value={customQty}
            onChange={(e) => setCustomQty(Math.max(1, Number(e.target.value)))}
            className="sb-input text-sm w-20 text-right"
          />
          <div className="inline-flex rounded-lg border border-sb-line overflow-hidden">
            {PO_UNIT_OPTIONS.map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => setCustomUnit(unit)}
                className={`px-3 py-1.5 text-xs font-bold ${
                  customUnit === unit
                    ? "bg-sb-pink text-black"
                    : "bg-sb-panel2 text-sb-mute hover:text-sb-ink"
                }`}
              >
                {unit}
              </button>
            ))}
          </div>
          <button type="submit" className="sb-btn-dark text-xs text-sb-pink2">
            <Plus className="w-3.5 h-3.5" /> เพิ่ม
          </button>
        </div>
      </form>
    </section>
  );
}
