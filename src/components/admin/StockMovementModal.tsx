"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpDown, ArrowUpRight, ClipboardList, X } from "lucide-react";
import type {
  StockDirectionFilter,
  StockSourceFilter,
} from "@/domain/stock-movement";
import type { EnrichedProduct } from "@/services/product.service";
import type { ProductStockMovementResponse } from "@/services/stock-movement.service";
import { StockMovementTable } from "./StockMovementTable";

const SOURCE_OPTIONS: Array<{ value: StockSourceFilter; label: string }> = [
  { value: "ALL", label: "ทุกประเภท" },
  { value: "PO", label: "PO รับเข้า" },
  { value: "ORDER", label: "Order ตัดยอด/คืน" },
  { value: "ADJUST_IN", label: "Adjust-IN (+)" },
  { value: "ADJUST_OUT", label: "Adjust-OUT (-)" },
];

export function StockMovementModal({
  product,
  onClose,
  onOpenAdjust,
}: {
  product: EnrichedProduct;
  onClose: () => void;
  onOpenAdjust: (product: EnrichedProduct) => void;
}) {
  const [direction, setDirection] = useState<StockDirectionFilter>("ALL");
  const [source, setSource] = useState<StockSourceFilter>("ALL");
  const [data, setData] = useState<ProductStockMovementResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ direction, source });
    fetch(`/api/admin/products/${product.id}/movements?${qs.toString()}`)
      .then(async (res) => {
        const body = (await res.json()) as ProductStockMovementResponse & { error?: string };
        if (!res.ok) throw new Error(body.error || "โหลดประวัติสต็อกไม่สำเร็จ");
        return body;
      })
      .then((resData) => {
        if (!cancelled) setData(resData);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product.id, direction, source]);

  const summary = data?.summary;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 grid place-items-center p-4">
      <div className="sb-panel w-full max-w-4xl max-h-[88vh] flex flex-col gap-4 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-sb-pink2">STOCK CARD · {product.sku}</p>
            <h2 className="font-display font-bold text-xl">{product.name}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdjust(product);
              }}
              className="sb-btn text-xs min-h-[36px] px-3"
            >
              <ArrowUpDown className="w-3.5 h-3.5" /> Adjust IN / OUT
            </button>
            <Link
              href="/admin/purchase-orders"
              onClick={onClose}
              className="sb-btn-dark text-xs min-h-[36px] px-3"
            >
              <ClipboardList className="w-3.5 h-3.5" /> สร้าง PO
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="w-9 h-9 rounded-full bg-sb-panel2 grid place-items-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-xl bg-sb-panel2 border border-sb-line p-3">
            <p className="text-xs text-sb-mute">สต็อกคงเหลือปัจจุบัน</p>
            <p className="font-display font-extrabold text-2xl text-sb-ink mt-0.5">
              {summary?.currentStock ?? product.stockQty} <span className="text-xs font-normal text-sb-mute">ซอง</span>
            </p>
          </div>
          <div className="rounded-xl bg-sb-panel2 border border-sb-ok/30 p-3">
            <p className="text-xs text-sb-ok font-semibold inline-flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5" /> รับเข้าทั้งหมด (IN)
            </p>
            <p className="font-display font-extrabold text-2xl text-sb-ok mt-0.5">
              +{summary?.totalIn ?? 0}
            </p>
            <p className="text-[11px] text-sb-mute">
              PO +{summary?.poIn ?? 0} · Adjust-IN +{summary?.adjustIn ?? 0}
            </p>
          </div>
          <div className="rounded-xl bg-sb-panel2 border border-sb-orange/30 p-3">
            <p className="text-xs text-sb-orange font-semibold inline-flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5" /> จ่ายออกทั้งหมด (OUT)
            </p>
            <p className="font-display font-extrabold text-2xl text-sb-orange mt-0.5">
              -{summary?.totalOut ?? 0}
            </p>
            <p className="text-[11px] text-sb-mute">
              Order -{summary?.orderOut ?? 0} · Adjust-OUT -{summary?.adjustOut ?? 0}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(["ALL", "IN", "OUT"] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => setDirection(dir)}
              className={`px-3 py-1.5 rounded-full font-semibold border transition ${
                direction === dir
                  ? "bg-sb-pink text-[#1a1205] border-sb-pink"
                  : "border-sb-line text-sb-mute hover:text-sb-ink"
              }`}
            >
              {dir === "ALL" ? "ทั้งหมด (IN & OUT)" : dir === "IN" ? "เฉพาะรับเข้า (IN)" : "เฉพาะจ่ายออก (OUT)"}
            </button>
          ))}
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as StockSourceFilter)}
            className="sb-input min-h-[34px] py-1 text-xs max-w-[190px] ml-auto"
          >
            {SOURCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-auto border border-sb-line rounded-xl">
          {loading ? (
            <p className="p-8 text-center text-sm text-sb-mute">กำลังโหลดประวัติสต็อก...</p>
          ) : error ? (
            <p className="p-8 text-center text-sm text-red-400">{error}</p>
          ) : !data || data.movements.length === 0 ? (
            <p className="p-8 text-center text-sm text-sb-mute">ยังไม่มีรายการความเคลื่อนไหวสต็อกในตัวกรองนี้</p>
          ) : (
            <StockMovementTable movements={data.movements} onNavigate={onClose} />
          )}
        </div>
      </div>
    </div>
  );
}
