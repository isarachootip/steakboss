"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import {
  extractPoCategories,
  filterPoProducts,
} from "@/domain/po-product-search";
import type { PoProductOption } from "./po-ui-helpers";

export function PoProductSearchPicker({
  productOptions,
  selectedProductIds,
  onSelectProduct,
  onAddCustom,
  placeholder = "พิมพ์ค้นหาชื่อสินค้า หรือรหัส SKU ในหมวดที่เลือก...",
}: {
  productOptions: PoProductOption[];
  selectedProductIds: ReadonlySet<string>;
  onSelectProduct: (product: PoProductOption) => void;
  onAddCustom?: (customName: string) => void;
  placeholder?: string;
}) {
  const categories = useMemo(
    () => extractPoCategories(productOptions),
    [productOptions]
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const hasCategory = selectedCategoryId.length > 0;
  const matches = useMemo(
    () =>
      hasCategory
        ? filterPoProducts(productOptions, query, {
            categoryId: selectedCategoryId,
            excludeIds: selectedProductIds,
            limit: 15,
          })
        : [],
    [hasCategory, productOptions, query, selectedCategoryId, selectedProductIds]
  );

  useEffect(() => {
    setActiveIdx(0);
  }, [query, selectedCategoryId, matches.length]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function selectCategory(catId: string) {
    setSelectedCategoryId(catId);
    setQuery("");
    setOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function pickProduct(prod: PoProductOption) {
    onSelectProduct(prod);
    setQuery("");
    setActiveIdx(0);
    inputRef.current?.focus();
  }

  function pickCustom() {
    if (!onAddCustom || !query.trim()) return;
    onAddCustom(query.trim());
    setQuery("");
    setOpen(false);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!hasCategory) return;
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
      setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((prev) => (matches.length > 0 ? (prev + 1) % matches.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((prev) =>
        matches.length > 0 ? (prev - 1 + matches.length) % matches.length : 0
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = matches[activeIdx];
      if (target) pickProduct(target);
      else if (onAddCustom && query.trim()) pickCustom();
    }
  }

  const trimmedQuery = query.trim();

  return (
    <div ref={containerRef} className="w-full space-y-2">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-sb-mute">
          1. เลือกหมวดหมู่สินค้าก่อน
          {!hasCategory && (
            <span className="text-sb-pink2 ml-1.5">(กรุณาคลิกเลือกหมวดหมู่)</span>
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
          ref={inputRef}
          type="text"
          disabled={!hasCategory}
          value={query}
          onFocus={() => hasCategory && setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            hasCategory ? placeholder : "เลือกหมวดหมู่ด้านบนก่อน เพื่อค้นหาชื่อสินค้า..."
          }
          className="sb-input text-sm pl-9 pr-8 w-full disabled:opacity-50 disabled:cursor-not-allowed"
          autoComplete="off"
        />
        {query && hasCategory && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sb-mute hover:text-sb-ink"
            aria-label="ล้างคำค้นหา"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {open && hasCategory && (
          <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl bg-sb-panel border border-sb-line shadow-2xl max-h-64 overflow-y-auto p-1.5 space-y-1">
            {matches.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-sb-mute">
                {trimmedQuery
                  ? `ไม่พบสินค้าที่ตรงกับ "${trimmedQuery}" ในหมวดนี้`
                  : "เลือกสินค้าในหมวดนี้ครบแล้ว หรือไม่มีสินค้า"}
              </div>
            ) : (
              matches.map((prod, idx) => (
                <button
                  key={prod.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => pickProduct(prod)}
                  className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-xs transition ${
                    idx === activeIdx
                      ? "bg-sb-panel2 border border-sb-pink/40"
                      : "hover:bg-sb-panel2/70 border border-transparent"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sb-pink2 font-bold shrink-0">
                        {prod.sku}
                      </span>
                      <span className="text-[11px] text-sb-mute">
                        สต็อก {prod.stockQty}
                      </span>
                    </div>
                    <p className="truncate text-sb-ink font-medium mt-0.5">{prod.name}</p>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 text-sb-ok font-semibold">
                    <Plus className="w-3.5 h-3.5" /> เพิ่ม
                  </span>
                </button>
              ))
            )}

            {onAddCustom && trimmedQuery && (
              <button
                type="button"
                onClick={pickCustom}
                className="w-full text-left px-3 py-2 rounded-lg bg-sb-bgDeep hover:bg-sb-panel2 border border-dashed border-sb-pink/50 text-xs text-sb-pink2 flex items-center gap-1.5 font-semibold"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  เพิ่มเป็นรายการพิมพ์เอง: &ldquo;{trimmedQuery}&rdquo;
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
