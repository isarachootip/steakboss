"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import {
  parseDecimalValue,
  parsePositiveIntValue,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
} from "@/domain/numeric-input";
import {
  DEFAULT_QUICK_PO_UNIT,
  PO_UNIT_OPTIONS,
  type PoUnitOption,
} from "@/domain/quick-po";

export function QuickPoCustomItemForm({
  onAddCustomItem,
}: {
  onAddCustomItem: (
    name: string,
    qty: number,
    unit: PoUnitOption,
    unitCostBaht: number
  ) => void;
}) {
  const [name, setName] = useState("");
  const [qtyText, setQtyText] = useState("1");
  const [unit, setUnit] = useState<PoUnitOption>(DEFAULT_QUICK_PO_UNIT);
  const [priceText, setPriceText] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    onAddCustomItem(
      clean,
      parsePositiveIntValue(qtyText, 1),
      unit,
      parseDecimalValue(priceText)
    );
    setName("");
    setQtyText("1");
    setPriceText("");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl bg-sb-bgDeep border border-dashed border-sb-line p-3 space-y-2.5"
    >
      <p className="text-xs font-semibold text-sb-pink2">
        + เพิ่มรายการพิมพ์เอง (สินค้าที่ไม่มีในระบบ)
      </p>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="พิมพ์ชื่อรายการสินค้า..."
        className="sb-input text-sm w-full"
      />
      <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={qtyText}
          onChange={(e) => setQtyText(sanitizeIntegerInput(e.target.value))}
          onBlur={() => setQtyText(String(parsePositiveIntValue(qtyText, 1)))}
          placeholder="จำนวน"
          aria-label="จำนวนรายการพิมพ์เอง"
          className="sb-input text-sm text-right sm:col-span-3"
        />
        <div className="inline-flex rounded-xl border border-sb-line overflow-hidden h-[44px] sm:col-span-4">
          {PO_UNIT_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setUnit(opt)}
              className={`flex-1 text-xs font-bold transition ${
                unit === opt
                  ? "bg-sb-pink text-black"
                  : "bg-sb-panel2 text-sb-mute hover:text-sb-ink"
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
          placeholder="ราคา/หน่วย (ถ้ามี)"
          aria-label="ราคาอ้างอิงต่อหน่วย"
          className="sb-input text-sm text-right col-span-2 sm:col-span-5"
        />
      </div>
      <button
        type="submit"
        disabled={!name.trim()}
        className="sb-btn-dark w-full justify-center text-xs text-sb-pink2"
      >
        <Plus className="w-4 h-4" /> เพิ่มรายการพิมพ์เอง
      </button>
    </form>
  );
}
