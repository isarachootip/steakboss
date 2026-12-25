"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import type {
  AdminCatalogProductOption,
  AdminOrderDraftLine,
} from "@/domain/admin-order-catalog";

interface AdminOrderSelectedLinesProps {
  lines: readonly AdminOrderDraftLine[];
  productMap: ReadonlyMap<string, AdminCatalogProductOption>;
  promotionTitleMap: ReadonlyMap<string, string>;
  onSetQty: (productId: string, qty: number) => void;
}

export function AdminOrderSelectedLines({
  lines,
  productMap,
  promotionTitleMap,
  onSetQty,
}: AdminOrderSelectedLinesProps) {
  if (lines.length === 0) {
    return (
      <p className="text-xs text-sb-mute text-center py-3 border border-dashed border-sb-line rounded-xl">
        คลิกเลือกสินค้าด้านบนเพื่อเพิ่มลงในคำสั่งซื้อ
      </p>
    );
  }

  return (
    <div className="space-y-1.5 pt-1 border-t border-sb-line">
      {lines.map((line) => {
        const p = productMap.get(line.productId);
        const promoLabel = line.promotionId
          ? promotionTitleMap.get(line.promotionId) ?? "โปรโมชัน"
          : p?.isOnPromotion
            ? "ราคาโปร"
            : null;
        return (
          <div
            key={line.productId}
            className="flex items-center justify-between gap-2 rounded-xl bg-sb-panel px-3 py-2 text-xs"
          >
            <div className="min-w-0 flex-1 flex items-center gap-1.5">
              <span className="font-semibold truncate">{p?.name ?? line.productId}</span>
              {promoLabel && (
                <span className="shrink-0 rounded bg-sb-orange/15 border border-sb-orange/35 px-1.5 py-0.5 text-[10px] font-semibold text-sb-orange truncate max-w-[120px]">
                  {promoLabel}
                </span>
              )}
            </div>
            <div className="inline-flex items-center border border-sb-line rounded-full">
              <button
                type="button"
                onClick={() => onSetQty(line.productId, line.quantity - 1)}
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
                  onSetQty(line.productId, Math.max(1, Number(e.target.value) || 1))
                }
                className="w-10 bg-transparent text-center font-bold focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onSetQty(line.productId, line.quantity + 1)}
                className="w-7 h-7 grid place-items-center"
                aria-label="เพิ่มจำนวน"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => onSetQty(line.productId, 0)}
              className="text-sb-mute hover:text-red-400 p-1"
              aria-label="ลบรายการ"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
