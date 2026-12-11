"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { calculateAutoPoOrderPricing } from "@/domain/auto-po-pricing";
import { formatBaht } from "@/lib/format";
import type { ApproveAutoPoPricingInput } from "@/schemas/purchase-order.schema";
import type { PurchaseOrderSourceOrderDto } from "@/services/purchase-order-types";

export function AutoPoPricingEditor({
  sourceOrder,
  busy,
  onApprove,
  onReject,
}: {
  sourceOrder: PurchaseOrderSourceOrderDto;
  busy: boolean;
  onApprove: (pricing: ApproveAutoPoPricingInput) => Promise<void>;
  onReject: () => Promise<void>;
}) {
  const items = useMemo(() => sourceOrder.items ?? [], [sourceOrder.items]);
  const [unitPrices, setUnitPrices] = useState<Record<string, number>>(() =>
    Object.fromEntries(items.map((it) => [it.id, it.unitPriceBaht]))
  );
  const [shippingBaht, setShippingBaht] = useState(sourceOrder.shippingBaht ?? 0);
  const [discountBaht, setDiscountBaht] = useState(sourceOrder.discountBaht ?? 0);

  const preview = useMemo(
    () =>
      calculateAutoPoOrderPricing({
        items: items.map((it) => ({
          orderItemId: it.id,
          quantity: it.quantity,
          unitPriceBaht: unitPrices[it.id] ?? it.unitPriceBaht,
        })),
        shippingBaht,
        discountBaht,
        codFeeBaht: sourceOrder.codFeeBaht ?? 0,
      }),
    [items, unitPrices, shippingBaht, discountBaht, sourceOrder.codFeeBaht]
  );

  async function handleSubmit() {
    await onApprove({
      items: items.map((it) => ({
        orderItemId: it.id,
        unitPriceBaht: Math.max(0, Number(unitPrices[it.id] ?? it.unitPriceBaht)),
      })),
      shippingBaht: Math.max(0, Number(shippingBaht)),
      discountBaht: Math.max(0, Number(discountBaht)),
    });
  }

  return (
    <div className="rounded-xl border border-fuchsia-500/40 bg-sb-bgDeep/80 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-fuchsia-200">
            สรุปราคาขายลูกค้าหลังได้ราคา PO จากโรงงาน (ยังไม่แจ้งลูกค้าจนกว่าจะกดอนุมัติ)
          </p>
          <p className="text-[11px] text-sb-mute">
            ตรวจสอบหรือปรับราคาขายต่อหน่วย ค่าส่ง และส่วนลด — เมื่อกดยืนยันระบบจะอัปเดตยอดออเดอร์และส่ง QR ให้ลูกค้าทันที
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-sb-line text-sb-mute">
              <th className="text-left py-1.5 pr-2">สินค้าในออเดอร์ลูกค้า</th>
              <th className="text-right py-1.5 px-2">จำนวน</th>
              <th className="text-right py-1.5 px-2">ราคาขาย/หน่วย (฿)</th>
              <th className="text-right py-1.5 pl-2">รวม</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sb-line">
            {items.map((it, idx) => (
              <tr key={it.id}>
                <td className="py-1.5 pr-2 font-medium text-sb-ink">{it.productName}</td>
                <td className="py-1.5 px-2 text-right whitespace-nowrap">× {it.quantity}</td>
                <td className="py-1.5 px-2 text-right">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={unitPrices[it.id] ?? 0}
                    onChange={(e) =>
                      setUnitPrices((prev) => ({
                        ...prev,
                        [it.id]: Number(e.target.value),
                      }))
                    }
                    className="sb-input text-xs text-right w-28 ml-auto py-1"
                  />
                </td>
                <td className="py-1.5 pl-2 text-right font-bold text-sb-pink2 whitespace-nowrap">
                  {formatBaht(preview.items[idx]?.lineTotalBaht ?? 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs">
        <label className="space-y-1">
          <span className="text-sb-mute">ค่าจัดส่งลูกค้า (บาท)</span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={shippingBaht}
            onChange={(e) => setShippingBaht(Number(e.target.value))}
            className="sb-input text-xs text-right py-1.5"
          />
        </label>
        <label className="space-y-1">
          <span className="text-sb-mute">ส่วนลดลูกค้า (บาท)</span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={discountBaht}
            onChange={(e) => setDiscountBaht(Number(e.target.value))}
            className="sb-input text-xs text-right py-1.5"
          />
        </label>
        <div className="rounded-lg bg-sb-panel2 border border-sb-line px-3 py-2 flex items-center justify-between">
          <span className="text-sb-mute">ยอดชำระสุทธิลูกค้า:</span>
          <strong className="font-display text-base text-sb-pink2">
            {formatBaht(preview.totalBaht)}
          </strong>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={onReject}
          className="sb-btn-dark text-xs text-sb-orange border border-sb-orange/40"
        >
          <XCircle className="w-4 h-4" /> ปฏิเสธ & ยกเลิกออเดอร์
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleSubmit}
          className="sb-btn text-xs"
        >
          <CheckCircle2 className="w-4 h-4" />
          {busy ? "กำลังสรุปราคา & ส่ง QR..." : "สรุปราคา & อนุมัติส่ง QR ให้ลูกค้า"}
        </button>
      </div>
    </div>
  );
}
