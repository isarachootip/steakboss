"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Lock, Send } from "lucide-react";
import { multiplyBaht, roundBaht } from "@/domain/money";
import {
  formatInitialDecimal,
  parseDecimalValue,
  parsePositiveIntValue,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
} from "@/domain/numeric-input";
import { formatBaht, formatDateTimeTH } from "@/lib/format";
import type { SupplierPricingPortalDto } from "@/services/quick-po-supplier-portal.service";

export function SupplierPricingPortal({
  token,
  initialData,
  actorName,
}: {
  token: string;
  initialData: SupplierPricingPortalDto;
  actorName: string;
}) {
  const [data, setData] = useState(initialData);
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialData.items.map((it) => [it.id, formatInitialDecimal(it.unitCostBaht)]))
  );
  const [qtys, setQtys] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialData.items.map((it) => [it.id, String(it.orderedQty)]))
  );
  const [shipping, setShipping] = useState(() => formatInitialDecimal(initialData.supplierShippingBaht));
  const [note, setNote] = useState(initialData.note);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const totalBaht = useMemo(() => {
    const itemsSum = data.items.reduce((sum, it) => {
      const unit = parseDecimalValue(prices[it.id] ?? "");
      const qty = parsePositiveIntValue(qtys[it.id] ?? "", it.orderedQty);
      return sum + roundBaht(multiplyBaht(unit, qty));
    }, 0);
    return roundBaht(itemsSum + parseDecimalValue(shipping));
  }, [data.items, prices, qtys, shipping]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    setSaving(true);
    const res = await fetch(`/api/po/price/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: data.items.map((it) => ({
          itemId: it.id,
          unitCostBaht: parseDecimalValue(prices[it.id] ?? ""),
          orderedQty: parsePositiveIntValue(qtys[it.id] ?? "", it.orderedQty),
        })),
        supplierShippingBaht: parseDecimalValue(shipping),
        note,
      }),
    });
    const json = (await res.json()) as { portal?: SupplierPricingPortalDto; error?: string };
    setSaving(false);
    if (!res.ok || !json.portal) {
      setErr(json.error || "ส่งราคาไม่สำเร็จ");
      return;
    }
    setData(json.portal);
    setMsg("ส่งราคาเรียบร้อยแล้ว ทีมงานจะตรวจสอบและแจ้งยืนยันต่อไป");
  }

  return (
    <main className="min-h-screen bg-sb-bg text-sb-ink py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        <header className="sb-panel flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sb-pink2">
              ใบขอราคาสินค้า (Supplier PO Pricing)
            </p>
            <h1 className="font-mono font-extrabold text-2xl mt-1">{data.poNo}</h1>
            <p className="text-xs text-sb-mute mt-1">
              ผู้ขาย: {data.supplierName} · ผู้เข้าใช้งาน: <strong className="text-sb-ink">{actorName}</strong>
            </p>
          </div>
          <div className="text-right text-xs text-sb-mute">
            <p>กำหนดส่ง: {new Date(data.expectedDate).toLocaleDateString("th-TH")}</p>
            {data.supplierSubmittedAt && (
              <p className="text-sb-ok mt-1">ส่งราคาล่าสุด: {formatDateTimeTH(data.supplierSubmittedAt)}</p>
            )}
          </div>
        </header>

        {data.isLocked && (
          <div className="rounded-xl bg-emerald-950/60 border border-emerald-600/60 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>ใบขอราคานี้ได้รับการอนุมัติและล็อกราคาเรียบร้อยแล้ว ไม่สามารถแก้ไขราคาเพิ่มเติมได้</span>
          </div>
        )}
        {msg && (
          <div className="rounded-xl bg-emerald-950/50 border border-sb-ok/50 px-4 py-3 text-sm text-sb-ok flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> <span>{msg}</span>
          </div>
        )}
        {err && (
          <div className="rounded-xl bg-red-950/50 border border-sb-orange/50 px-4 py-3 text-sm text-sb-orange">
            {err}
          </div>
        )}

        <form onSubmit={onSubmit} className="sb-panel space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-sb-line text-xs text-sb-mute">
                  <th className="text-left py-2">รายการสินค้า</th>
                  <th className="text-right py-2">จำนวน</th>
                  <th className="text-right py-2">ราคา/หน่วย (บาท)</th>
                  <th className="text-right py-2">รวม (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sb-line">
                {data.items.map((it) => {
                  const qtyText = qtys[it.id] ?? String(it.orderedQty);
                  const unitText = prices[it.id] ?? "";
                  const lineTotal = roundBaht(
                    multiplyBaht(parseDecimalValue(unitText), parsePositiveIntValue(qtyText, it.orderedQty))
                  );
                  return (
                    <tr key={it.id}>
                      <td className="py-3 pr-2">
                        <p className="font-semibold">{it.productNameSnapshot}</p>
                        <p className="text-xs text-sb-mute">
                          SKU: {it.skuSnapshot} {it.itemNote ? `· ${it.itemNote}` : ""}
                        </p>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            disabled={data.isLocked}
                            value={qtyText}
                            onChange={(e) =>
                              setQtys((p) => ({ ...p, [it.id]: sanitizeIntegerInput(e.target.value) }))
                            }
                            onBlur={() =>
                              setQtys((p) => ({
                                ...p,
                                [it.id]: String(parsePositiveIntValue(p[it.id] ?? "", 1)),
                              }))
                            }
                            className="sb-input text-sm text-right w-20 disabled:opacity-60"
                          />
                          <span className="text-xs text-sb-mute">{it.unitLabel}</span>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="0"
                          disabled={data.isLocked}
                          value={unitText}
                          onChange={(e) =>
                            setPrices((p) => ({ ...p, [it.id]: sanitizeDecimalInput(e.target.value) }))
                          }
                          className="sb-input text-sm text-right w-28 ml-auto disabled:opacity-60"
                        />
                      </td>
                      <td className="py-3 pl-2 text-right font-bold text-sb-pink2">{formatBaht(lineTotal)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-sb-line">
            <label className="space-y-1">
              <span className="text-sb-mute">ค่าขนส่ง / ค่าจัดส่ง (บาท)</span>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                disabled={data.isLocked}
                value={shipping}
                onChange={(e) => setShipping(sanitizeDecimalInput(e.target.value))}
                className="sb-input text-sm text-right disabled:opacity-60"
              />
            </label>
            <label className="space-y-1">
              <span className="text-sb-mute">หมายเหตุถึงทีมงาน</span>
              <input
                disabled={data.isLocked}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น สินค้าพร้อมส่งพรุ่งนี้"
                className="sb-input text-sm disabled:opacity-60"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-sb-line">
            <p className="text-sm">
              ยอดรวมเสนอราคาทั้งหมด:{" "}
              <strong className="font-display text-2xl text-sb-pink2">{formatBaht(totalBaht)}</strong>
            </p>
            {!data.isLocked && (
              <button type="submit" disabled={saving} className="sb-btn text-sm">
                <Send className="w-4 h-4" /> {saving ? "กำลังส่งราคา..." : "ยืนยันส่งราคากลับ"}
              </button>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}
