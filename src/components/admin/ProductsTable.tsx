"use client";

import { ArrowUpDown, History, Pencil, Trash2 } from "lucide-react";
import type { EnrichedProduct } from "@/services/product.service";
import { formatBaht } from "@/lib/format";

export function ProductsTable({
  products,
  includeCost,
  canEdit,
  onToggleActive,
  onEdit,
  onAdjustStock,
  onViewMovements,
  onDelete,
}: {
  products: EnrichedProduct[];
  includeCost: boolean;
  canEdit: boolean;
  onToggleActive: (id: string, isActive: boolean) => void;
  onEdit: (product: EnrichedProduct) => void;
  onAdjustStock: (product: EnrichedProduct) => void;
  onViewMovements: (product: EnrichedProduct) => void;
  onDelete: (product: EnrichedProduct) => void;
}) {
  return (
    <div className="sb-panel overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-sb-line text-sb-mute font-display">
            <th className="text-left py-2.5 pr-3">SKU</th>
            <th className="text-left py-2.5">สินค้า</th>
            <th className="text-right py-2.5">ปลีกแช่แข็ง</th>
            <th className="text-right py-2.5">ราคาส่ง</th>
            <th className="text-right py-2.5">โปรยกลัง</th>
            {includeCost && <th className="text-right py-2.5">ทุน</th>}
            <th className="text-right py-2.5">สต็อก</th>
            <th className="text-center py-2.5">เปิดขาย</th>
            <th className="text-right py-2.5">จัดการ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-sb-line">
          {products.length === 0 && (
            <tr>
              <td
                colSpan={includeCost ? 9 : 8}
                className="py-10 text-center text-sb-mute"
              >
                ไม่พบสินค้าที่ตรงกับเงื่อนไขการกรอง
              </td>
            </tr>
          )}
          {products.map((p) => (
            <tr key={p.id}>
              <td className="py-3 pr-3 align-middle">
                <span className="inline-block font-mono text-xs px-2 py-0.5 rounded-md bg-sb-panel2 border border-sb-line text-sb-pink2 whitespace-nowrap">
                  {p.sku}
                </span>
              </td>
              <td className="py-3 pr-3">
                <div className="flex items-center gap-3">
                  <img
                    src={p.platedImgUrl}
                    alt={p.name}
                    className="w-11 h-11 rounded-lg object-cover"
                  />
                  <div>
                    <p className="font-bold">{p.name}</p>
                    <p className="text-xs text-sb-mute">
                      {p.categoryName} · {p.weightGrams}g
                      {p.packSize > 1 ? ` (${p.packSize} ชิ้น/แพ็ค)` : ""}
                      {p.isBundle ? " · BUNDLE" : ""}
                    </p>
                  </div>
                </div>
              </td>
              <td className="py-3 text-right font-bold">{formatBaht(p.priceBaht)}</td>
              <td className="py-3 text-right font-semibold text-sb-pink2">
                {p.wholesalePriceBaht > 0 ? formatBaht(p.wholesalePriceBaht) : "–"}
              </td>
              <td className="py-3 text-right text-xs text-sb-ok">
                {p.bulkPriceBaht !== null && p.bulkMinQty > 0
                  ? `${formatBaht(p.bulkPriceBaht)} (${p.bulkMinQty}+)`
                  : "–"}
              </td>
              {includeCost && (
                <td className="py-3 text-right text-sb-mute">
                  {formatBaht(p.costBaht ?? 0)}
                </td>
              )}
              <td className="py-3 text-right">
                {p.isBundle ? (
                  <span className={`font-bold ${p.isLowStock ? "text-sb-orange" : "text-sb-ok"}`}>
                    {p.availableStock}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onViewMovements(p)}
                    className={`font-bold underline decoration-dotted underline-offset-4 hover:brightness-125 ${
                      p.isLowStock ? "text-sb-orange" : "text-sb-ok"
                    }`}
                    title="คลิกดู Stock Movement (IN / OUT) ของ SKU นี้"
                  >
                    {p.availableStock}
                  </button>
                )}
              </td>
              <td className="py-3 text-center">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={p.isActive}
                  onChange={(e) => onToggleActive(p.id, e.target.checked)}
                  className="w-5 h-5 accent-sb-pink"
                />
              </td>
              <td className="py-3 text-right">
                <div className="inline-flex gap-1.5">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(p)}
                      className="sb-btn-dark text-xs px-2.5"
                    >
                      <Pencil className="w-3.5 h-3.5" /> แก้ไข
                    </button>
                  )}
                  {!p.isBundle && (
                    <>
                      <button
                        type="button"
                        onClick={() => onViewMovements(p)}
                        className="sb-btn-dark text-xs px-2.5"
                        title="ดูประวัติสต็อกเข้า-ออก (PO / Order / Adjust)"
                      >
                        <History className="w-3.5 h-3.5" /> เข้า-ออก
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdjustStock(p)}
                        className="sb-btn-dark text-xs px-2.5"
                        title="ปรับสต็อกเพิ่มยอด / ตัดยอด / ตรวจนับจริง"
                      >
                        <ArrowUpDown className="w-3.5 h-3.5" /> ปรับสต็อก
                      </button>
                    </>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onDelete(p)}
                      className="sb-btn-dark text-xs px-2"
                      aria-label={`ลบสินค้า ${p.name}`}
                      title="ลบสินค้า"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-sb-orange" />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
