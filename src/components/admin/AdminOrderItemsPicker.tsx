"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { formatBaht } from "@/lib/format";

export interface AdminCatalogProductOption {
  id: string;
  sku: string;
  name: string;
  categoryName: string;
  priceBaht: number;
  activePromoPriceBaht: number | null;
  isOnPromotion: boolean;
  wholesalePriceBaht: number;
  availableStock: number;
}

export interface AdminOrderDraftLine {
  productId: string;
  quantity: number;
}

export function AdminOrderItemsPicker({
  products,
  lines,
  onChange,
}: {
  products: readonly AdminCatalogProductOption[];
  lines: readonly AdminOrderDraftLine[];
  onChange: (next: AdminOrderDraftLine[]) => void;
}) {
  const [query, setQuery] = useState("");
  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.categoryName.toLowerCase().includes(q)
        )
      : products;
    return list.slice(0, 8);
  }, [products, query]);

  function addProduct(productId: string) {
    const idx = lines.findIndex((l) => l.productId === productId);
    if (idx >= 0) {
      onChange(
        lines.map((l, i) =>
          i === idx ? { ...l, quantity: Math.min(100, l.quantity + 1) } : l
        )
      );
      return;
    }
    onChange([...lines, { productId, quantity: 1 }]);
  }

  function setQty(productId: string, qty: number) {
    if (qty <= 0) {
      onChange(lines.filter((l) => l.productId !== productId));
      return;
    }
    onChange(
      lines.map((l) =>
        l.productId === productId ? { ...l, quantity: Math.min(100, qty) } : l
      )
    );
  }

  return (
    <div className="space-y-3 rounded-2xl bg-sb-panel2/60 border border-sb-line p-3.5">
      <p className="text-xs font-display font-bold text-sb-pink2">
        2. เลือกรายการสินค้า ({lines.reduce((s, l) => s + l.quantity, 0)} แพ็ค)
      </p>

      <div className="relative">
        <Search className="w-4 h-4 text-sb-mute absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ค้นหาชื่อสินค้า / SKU / หมวดหมู่..."
          className="sb-input min-h-[38px] pl-9 text-xs"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
        {filtered.map((p) => {
          const activePrice =
            p.isOnPromotion && p.activePromoPriceBaht !== null
              ? Math.min(p.priceBaht, p.activePromoPriceBaht)
              : p.priceBaht;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => addProduct(p.id)}
              className="flex items-center justify-between gap-2 rounded-xl border border-sb-line bg-sb-panel px-2.5 py-1.5 text-left hover:border-sb-gold/60 transition"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{p.name}</p>
                <p className="text-[11px] text-sb-mute">
                  {formatBaht(activePrice)} · คงเหลือ {p.availableStock}
                </p>
              </div>
              <span className="shrink-0 w-7 h-7 rounded-lg bg-sb-panel2 grid place-items-center text-sb-pink2">
                <Plus className="w-3.5 h-3.5" />
              </span>
            </button>
          );
        })}
      </div>

      {lines.length === 0 ? (
        <p className="text-xs text-sb-mute text-center py-3 border border-dashed border-sb-line rounded-xl">
          คลิกเลือกสินค้าด้านบนเพื่อเพิ่มลงในคำสั่งซื้อ
        </p>
      ) : (
        <div className="space-y-1.5 pt-1 border-t border-sb-line">
          {lines.map((line) => {
            const p = productMap.get(line.productId);
            return (
              <div
                key={line.productId}
                className="flex items-center justify-between gap-2 rounded-xl bg-sb-panel px-3 py-2 text-xs"
              >
                <span className="font-semibold truncate flex-1">
                  {p?.name ?? line.productId}
                </span>
                <div className="inline-flex items-center border border-sb-line rounded-full">
                  <button
                    type="button"
                    onClick={() => setQty(line.productId, line.quantity - 1)}
                    className="w-7 h-7 grid place-items-center"
                    aria-label="ลดจำนวน"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={line.quantity}
                    onChange={(e) =>
                      setQty(line.productId, Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-10 bg-transparent text-center font-bold focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setQty(line.productId, line.quantity + 1)}
                    className="w-7 h-7 grid place-items-center"
                    aria-label="เพิ่มจำนวน"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setQty(line.productId, 0)}
                  className="text-sb-mute hover:text-red-400 p-1"
                  aria-label="ลบรายการ"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
