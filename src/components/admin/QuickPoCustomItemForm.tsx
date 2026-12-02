"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { parseDecimalValue, parsePositiveIntValue, sanitizeDecimalInput, sanitizeIntegerInput } from "@/domain/numeric-input";
import { findDuplicateProductByName } from "@/domain/quick-draft-product";
import { DEFAULT_QUICK_PO_UNIT, PO_UNIT_OPTIONS, type PoUnitOption } from "@/domain/quick-po";
import type { PoProductOption } from "./po-ui-helpers";
import { requestCreateQuickDraftProduct } from "./quick-po-api";
import { QuickPoDuplicateBanner } from "./QuickPoCustomItemsStrip";

export interface QuickPoCategoryItem {
  id: string;
  slug: string;
  name: string;
}

interface QuickPoCustomItemFormProps {
  categories: readonly QuickPoCategoryItem[];
  defaultCategoryId: string;
  productOptions: readonly PoProductOption[];
  onCreatedDraftProduct: (product: PoProductOption, qty: number, unit: PoUnitOption) => void;
  onUseExistingProduct: (product: PoProductOption, qty: number, unit: PoUnitOption) => void;
  onAddCustomItem: (name: string, qty: number, unit: PoUnitOption, unitCostBaht: number) => void;
}

export function QuickPoCustomItemForm({
  categories,
  defaultCategoryId,
  productOptions,
  onCreatedDraftProduct,
  onUseExistingProduct,
  onAddCustomItem,
}: QuickPoCustomItemFormProps) {
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(defaultCategoryId || categories[0]?.id || "");
  const [qtyText, setQtyText] = useState("1");
  const [unit, setUnit] = useState<PoUnitOption>(DEFAULT_QUICK_PO_UNIT);
  const [priceText, setPriceText] = useState("");
  const [saveToMaster, setSaveToMaster] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [serverDup, setServerDup] = useState<PoProductOption | null>(null);

  useEffect(() => {
    if (defaultCategoryId && categories.some((c) => c.id === defaultCategoryId)) {
      setCategoryId(defaultCategoryId);
    }
  }, [defaultCategoryId, categories]);

  const localDup = useMemo(
    () => (saveToMaster ? findDuplicateProductByName(productOptions, name) : null),
    [name, productOptions, saveToMaster]
  );
  const duplicateProduct = localDup ?? serverDup;

  function resetFields() {
    setName(""); setQtyText("1"); setPriceText(""); setErr(null); setServerDup(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setServerDup(null);
    const clean = name.trim();
    if (clean.length < 2) return setErr("กรุณาระบุชื่อสินค้าอย่างน้อย 2 ตัวอักษร");

    const qty = parsePositiveIntValue(qtyText, 1);
    const price = parseDecimalValue(priceText);
    if (!saveToMaster) { onAddCustomItem(clean, qty, unit, price); return resetFields(); }
    if (localDup) return setErr(`มีสินค้าชื่อ "${localDup.name}" อยู่ในระบบแล้ว (${localDup.sku})`);

    const chosenCatId = categoryId || categories[0]?.id || "";
    if (!chosenCatId) return setErr("กรุณาเลือกหมวดหมู่สินค้า");

    setSaving(true);
    const result = await requestCreateQuickDraftProduct({ name: clean, categoryId: chosenCatId, wholesalePriceBaht: price });
    setSaving(false);

    if (!result.ok) { if (result.duplicate) setServerDup(result.duplicate); return setErr(result.error); }
    onCreatedDraftProduct(result.product, qty, unit);
    resetFields();
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl bg-sb-bgDeep border border-dashed border-sb-line p-3 space-y-2.5">
      <label className="inline-flex items-start gap-2 text-xs cursor-pointer select-none">
        <input
          type="checkbox"
          checked={saveToMaster}
          onChange={(e) => {
            setSaveToMaster(e.target.checked);
            setErr(null);
            setServerDup(null);
          }}
          className="w-4 h-4 mt-0.5 accent-sb-pink shrink-0"
        />
        <span>
          <strong className="text-sb-pink2">บันทึกเข้า Product Master ไว้ใช้รอบหน้า (Draft)</strong>
          <span className="block text-[11px] text-sb-mute">
            สร้างรหัส SKU อัตโนมัติแบบยังไม่เปิดขายหน้าร้าน — โผล่ทั้ง Tab Product และ Tab Ordering ทันที
          </span>
        </span>
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input
          value={name}
          onChange={(e) => { setName(e.target.value); setErr(null); setServerDup(null); }}
          placeholder="พิมพ์ชื่อสินค้า *"
          className={`sb-input text-sm ${saveToMaster ? "sm:col-span-7" : "sm:col-span-12"}`}
        />
        {saveToMaster && (
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="หมวดหมู่สินค้าใหม่"
            className="sb-input text-sm sm:col-span-5"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>หมวด: {c.name}</option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={qtyText}
          onChange={(e) => setQtyText(sanitizeIntegerInput(e.target.value))}
          onBlur={() => setQtyText(String(parsePositiveIntValue(qtyText, 1)))}
          placeholder="จำนวน"
          aria-label="จำนวนรายการ"
          className="sb-input text-sm text-right sm:col-span-3"
        />
        <div className="inline-flex rounded-xl border border-sb-line overflow-hidden h-[44px] sm:col-span-4">
          {PO_UNIT_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setUnit(opt)}
              className={`flex-1 text-xs font-bold transition ${
                unit === opt ? "bg-sb-pink text-black" : "bg-sb-panel2 text-sb-mute hover:text-sb-ink"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={priceText}
          onChange={(e) => setPriceText(sanitizeDecimalInput(e.target.value))}
          placeholder="ราคาส่งอ้างอิง (ถ้ามี)"
          aria-label="ราคาส่งอ้างอิงต่อหน่วย"
          className="sb-input text-sm text-right col-span-2 sm:col-span-5"
        />
      </div>

      {duplicateProduct && (
        <QuickPoDuplicateBanner
          product={duplicateProduct}
          onUseExisting={() => {
            onUseExistingProduct(duplicateProduct, parsePositiveIntValue(qtyText, 1), unit);
            resetFields();
          }}
        />
      )}

      {err && !duplicateProduct && <p className="text-xs text-sb-orange font-semibold">{err}</p>}

      <button
        type="submit"
        disabled={saving || !name.trim() || Boolean(duplicateProduct)}
        className="sb-btn-dark w-full justify-center text-xs text-sb-pink2"
      >
        {saving ? (
          <><Loader2 className="w-4 h-4 animate-spin" /> กำลังสร้างสินค้า Draft...</>
        ) : (
          <><Plus className="w-4 h-4" />{saveToMaster ? "สร้างสินค้า Draft & เพิ่มเข้า Ordering" : "เพิ่มรายการพิมพ์เอง (เฉพาะใบนี้)"}</>
        )}
      </button>
    </form>
  );
}
