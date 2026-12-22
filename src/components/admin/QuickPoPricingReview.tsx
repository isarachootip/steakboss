"use client";

import { useMemo, useState } from "react";
import { Lock } from "lucide-react";
import {
  calculateQuickPoCustomerTotals,
  type CustomerType,
} from "@/domain/quick-po";
import { formatBaht } from "@/lib/format";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";

export function QuickPoPricingReview({
  order,
  onApproved,
}: {
  order: PurchaseOrderDetailDto;
  onApproved: (updated: PurchaseOrderDetailDto, message: string) => void;
}) {
  const [sellPrices, setSellPrices] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      order.items.map((it) => [
        it.id,
        (it.sellUnitPriceBaht ?? 0) > 0 ? it.sellUnitPriceBaht! : it.unitCostBaht ?? 0,
      ])
    )
  );
  const [customerShippingBaht, setCustomerShippingBaht] = useState(
    order.customerShippingBaht || order.supplierShippingBaht || 0
  );
  const [customerDiscountBaht, setCustomerDiscountBaht] = useState(
    order.customerDiscountBaht || 0
  );
  const [customerType, setCustomerType] = useState<CustomerType>(order.customerType);
  const [taxCompanyName, setTaxCompanyName] = useState(order.taxCompanyName);
  const [taxId, setTaxId] = useState(order.taxId);
  const [taxAddress, setTaxAddress] = useState(order.taxAddress);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const preview = useMemo(
    () =>
      calculateQuickPoCustomerTotals({
        items: order.items.map((it) => ({
          orderedQty: it.orderedQty,
          unitCostBaht: it.unitCostBaht ?? 0,
          sellUnitPriceBaht: sellPrices[it.id] ?? it.unitCostBaht ?? 0,
        })),
        customerType,
        customerShippingBaht,
        customerDiscountBaht,
        supplierShippingBaht: order.supplierShippingBaht ?? 0,
        supplierDiscountBaht: order.supplierDiscountBaht ?? 0,
      }),
    [order.items, order.supplierShippingBaht, order.supplierDiscountBaht, sellPrices, customerType, customerShippingBaht, customerDiscountBaht]
  );

  async function handleApprove() {
    if (!window.confirm("ยืนยันอนุมัติราคาและล็อกลิงก์ SteakBoss เพื่อสร้างลิงก์ชำระเงินให้ลูกค้า?")) {
      return;
    }
    setErr(null);
    setSaving(true);
    const res = await fetch(`/api/admin/purchase-orders/${order.id}/approve-pricing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: order.items.map((it) => ({
          itemId: it.id,
          sellUnitPriceBaht: Number(sellPrices[it.id] ?? it.unitCostBaht ?? 0),
        })),
        customerShippingBaht: Number(customerShippingBaht),
        customerDiscountBaht: Number(customerDiscountBaht),
        customerType,
        taxCompanyName,
        taxId,
        taxAddress,
      }),
    });
    const data = (await res.json()) as { purchaseOrder?: PurchaseOrderDetailDto; error?: string };
    setSaving(false);
    if (!res.ok || !data.purchaseOrder) {
      setErr(data.error || "อนุมัติราคาไม่สำเร็จ");
      return;
    }
    onApproved(data.purchaseOrder, "อนุมัติและล็อกราคาเรียบร้อยแล้ว — พร้อมส่งลิงก์ให้ลูกค้าชำระเงิน");
  }

  return (
    <div className="rounded-xl border border-violet-500/40 bg-violet-950/20 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display font-bold text-base text-violet-200">
            ตรวจสอบราคาจาก SteakBoss & ตั้งราคาขายลูกค้า
          </h3>
          <p className="text-xs text-sb-mute">
            สามารถยืนราคาเดิมหรือบวกกำไรเพิ่มรายรายการได้ เมื่อกดอนุมัติระบบจะล็อกลิงก์ SteakBoss ทันที
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <label className="inline-flex items-center gap-1 cursor-pointer">
            <input type="radio" checked={customerType === "INDIVIDUAL"} onChange={() => setCustomerType("INDIVIDUAL")} />
            <span>บุคคลธรรมดา</span>
          </label>
          <label className="inline-flex items-center gap-1 cursor-pointer text-sb-pink2">
            <input type="radio" checked={customerType === "CORPORATE"} onChange={() => setCustomerType("CORPORATE")} />
            <span>นิติบุคคล (VAT 7%)</span>
          </label>
        </div>
      </div>

      {customerType === "CORPORATE" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <input value={taxCompanyName} onChange={(e) => setTaxCompanyName(e.target.value)} placeholder="ชื่อบริษัท *" className="sb-input text-sm" />
          <input value={taxId} onChange={(e) => setTaxId(e.target.value)} placeholder="เลขประจำตัวผู้เสียภาษี" className="sb-input text-sm" />
          <input value={taxAddress} onChange={(e) => setTaxAddress(e.target.value)} placeholder="ที่อยู่ออกใบกำกับภาษี" className="sb-input text-sm" />
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-sb-line text-xs text-sb-mute">
              <th className="text-left py-2">รายการ</th>
              <th className="text-right py-2">จำนวน</th>
              <th className="text-right py-2">ราคา SteakBoss/หน่วย</th>
              <th className="text-right py-2">ราคาขายลูกค้า/หน่วย</th>
              <th className="text-right py-2">รวมขาย</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sb-line">
            {order.items.map((it, idx) => (
              <tr key={it.id}>
                <td className="py-2 pr-2 font-medium">{it.productNameSnapshot}</td>
                <td className="py-2 px-2 text-right">{it.orderedQty} {it.unitLabel}</td>
                <td className="py-2 px-2 text-right text-sb-mute">{formatBaht(it.unitCostBaht ?? 0)}</td>
                <td className="py-2 px-2 text-right">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={sellPrices[it.id] ?? 0}
                    onChange={(e) => setSellPrices((p) => ({ ...p, [it.id]: Number(e.target.value) }))}
                    className="sb-input text-sm text-right w-28 ml-auto"
                  />
                </td>
                <td className="py-2 pl-2 text-right font-bold text-sb-pink2">
                  {formatBaht(preview.sellLineTotals[idx] ?? 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <label className="space-y-1">
          <span className="text-sb-mute">ค่าส่งเรียกเก็บลูกค้า (บาท)</span>
          <input type="number" min={0} step="0.01" value={customerShippingBaht} onChange={(e) => setCustomerShippingBaht(Number(e.target.value))} className="sb-input text-sm text-right" />
        </label>
        <label className="space-y-1">
          <span className="text-sb-mute">ส่วนลดลูกค้า (บาท)</span>
          <input type="number" min={0} step="0.01" value={customerDiscountBaht} onChange={(e) => setCustomerDiscountBaht(Number(e.target.value))} className="sb-input text-sm text-right" />
        </label>
        <div className="rounded-lg bg-sb-bgDeep border border-sb-line p-2.5 space-y-1">
          {(order.supplierShippingBaht ?? 0) > 0 && (
            <div className="flex justify-between text-amber-300">
              <span>ค่าใช้จ่าย (ค่าส่ง/ค่ากล่องโรงงาน):</span>
              <span>+{formatBaht(order.supplierShippingBaht ?? 0)}</span>
            </div>
          )}
          {(order.supplierDiscountBaht ?? 0) > 0 && (
            <div className="flex justify-between text-sb-ok">
              <span>ส่วนลดท้ายบิลโรงงาน:</span>
              <span>-{formatBaht(order.supplierDiscountBaht ?? 0)}</span>
            </div>
          )}
          <div className="flex justify-between"><span>ต้นทุน SteakBoss สุทธิ:</span><span>{formatBaht(preview.supplierTotalCostBaht)}</span></div>
          {preview.vatRate > 0 && <div className="flex justify-between text-amber-300"><span>VAT 7%:</span><span>{formatBaht(preview.vatAmountBaht)}</span></div>}
          <div className="flex justify-between font-bold text-sb-pink2 text-sm"><span>ยอดลูกค้าต้องจ่าย:</span><span>{formatBaht(preview.customerTotalBaht)}</span></div>
          <div className="flex justify-between text-sb-ok"><span>กำไรขั้นต้น (ไม่รวม VAT):</span><span>{formatBaht(preview.estimatedProfitBaht)}</span></div>
        </div>
      </div>

      {err && <p className="text-sm text-sb-orange font-semibold">{err}</p>}

      <div className="flex justify-end">
        <button type="button" disabled={saving} onClick={handleApprove} className="sb-btn text-sm">
          <Lock className="w-4 h-4" /> {saving ? "กำลังอนุมัติ..." : "อนุมัติราคา & ล็อก (สร้างลิงก์จ่ายเงินลูกค้า)"}
        </button>
      </div>
    </div>
  );
}
