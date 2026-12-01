"use client";

import { useState } from "react";
import { CheckCircle2, Clock, Upload } from "lucide-react";
import { formatBaht, formatDateTimeTH } from "@/lib/format";
import { resizeSlipImageToDataUrl } from "@/lib/client-image-resize";
import type { CustomerPaymentPortalDto } from "@/services/quick-po-customer-portal.service";

export function CustomerPaymentPortal({
  token,
  initialData,
  actorName,
}: {
  token: string;
  initialData: CustomerPaymentPortalDto;
  actorName: string;
}) {
  const [data, setData] = useState(initialData);
  const [slipBase64, setSlipBase64] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const isPaid = data.customerPaymentStatus === "VERIFIED" || data.status === "OPEN" || data.status === "PARTIAL" || data.status === "RECEIVED";

  async function onPickSlip(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    try {
      const { dataUrl } = await resizeSlipImageToDataUrl(file);
      setSlipBase64(dataUrl);
    } catch {
      setErr("ไม่สามารถอ่านไฟล์รูปสลิปได้ กรุณาลองใหม่");
    }
  }

  async function onSubmitSlip(e: React.FormEvent) {
    e.preventDefault();
    if (!slipBase64) {
      setErr("กรุณาเลือกรูปสลิปการโอนเงินก่อนส่ง");
      return;
    }
    setErr(null);
    setMsg(null);
    setSubmitting(true);
    const res = await fetch(`/api/po/pay/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slipBase64 }),
    });
    const json = (await res.json()) as {
      portal?: CustomerPaymentPortalDto;
      paymentStatus?: string;
      reason?: string;
      error?: string;
    };
    setSubmitting(false);
    if (!res.ok || !json.portal) {
      setErr(json.error || "ส่งสลิปไม่สำเร็จ");
      return;
    }
    setData(json.portal);
    setSlipBase64("");
    if (json.paymentStatus === "VERIFIED") {
      setMsg("ตรวจสลิปและยืนยันรับยอดชำระเงินเรียบร้อยแล้ว! ขอบคุณที่ใช้บริการครับ");
    } else if (json.paymentStatus === "SLIP_SUBMITTED") {
      setMsg("ได้รับสลิปเรียบร้อยแล้ว ทีมงานกำลังตรวจสอบยอดชำระให้ท่านครับ");
    } else {
      setErr(json.reason || "สลิปไม่ผ่านการตรวจสอบ กรุณาตรวจสอบยอดโอนแล้วแนบใหม่");
    }
  }

  return (
    <main className="min-h-screen bg-sb-bg text-sb-ink py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        <header className="sb-panel flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sb-pink2">
              ใบสรุปรายการ & ชำระเงิน · SteakBoss
            </p>
            <h1 className="font-mono font-extrabold text-2xl mt-1">{data.poNo}</h1>
            <p className="text-xs text-sb-mute mt-1">
              ลูกค้า: <strong className="text-sb-ink">{data.customerName}</strong> · เข้าสู่ระบบโดย: {actorName}
            </p>
          </div>
          <span className="text-xs px-3 py-1 rounded-full bg-sb-panel2 border border-sb-line">
            {data.customerType === "CORPORATE" ? "นิติบุคคล (VAT 7%)" : "บุคคลธรรมดา"}
          </span>
        </header>

        {data.customerType === "CORPORATE" && data.taxCompanyName && (
          <div className="sb-panel text-xs space-y-1">
            <p className="font-bold text-sb-pink2">ข้อมูลใบกำกับภาษี</p>
            <p>{data.taxCompanyName} {data.taxId ? `· เลขผู้เสียภาษี: ${data.taxId}` : ""}</p>
            {data.taxAddress && <p className="text-sb-mute">{data.taxAddress}</p>}
          </div>
        )}

        <section className="sb-panel space-y-3">
          <h2 className="font-display font-bold text-base">รายการสินค้า</h2>
          <div className="divide-y divide-sb-line text-sm">
            {data.items.map((it) => (
              <div key={it.id} className="py-2.5 flex justify-between gap-3">
                <div>
                  <p className="font-semibold">{it.productNameSnapshot}</p>
                  <p className="text-xs text-sb-mute">
                    {it.orderedQty} {it.unitLabel} × {formatBaht(it.sellUnitPriceBaht)}
                    {it.itemNote ? ` · ${it.itemNote}` : ""}
                  </p>
                </div>
                <p className="font-bold whitespace-nowrap">{formatBaht(it.sellLineTotalBaht)}</p>
              </div>
            ))}
          </div>

          <div className="border-t border-sb-line pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-sb-mute">
              <span>รวมค่าสินค้า</span>
              <span>{formatBaht(data.customerSubtotalBaht)}</span>
            </div>
            {data.customerShippingBaht > 0 && (
              <div className="flex justify-between text-sb-mute">
                <span>ค่าจัดส่ง</span>
                <span>{formatBaht(data.customerShippingBaht)}</span>
              </div>
            )}
            {data.customerDiscountBaht > 0 && (
              <div className="flex justify-between text-sb-ok">
                <span>ส่วนลด</span>
                <span>-{formatBaht(data.customerDiscountBaht)}</span>
              </div>
            )}
            {data.vatRate > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>ภาษีมูลค่าเพิ่ม (VAT 7%)</span>
                <span>{formatBaht(data.vatAmountBaht)}</span>
              </div>
            )}
            <div className="flex justify-between font-display font-extrabold text-xl text-sb-pink2 pt-2 border-t border-sb-line">
              <span>ยอดชำระสุทธิ</span>
              <span>{formatBaht(data.customerTotalBaht)}</span>
            </div>
          </div>
        </section>

        {isPaid ? (
          <section className="sb-panel border-sb-ok/60 bg-emerald-950/30 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-sb-ok mx-auto" />
            <h2 className="font-display font-bold text-xl text-sb-ok">ชำระเงินเรียบร้อยแล้ว</h2>
            <p className="text-xs text-sb-mute">
              {data.customerPaidAt ? `ยืนยันยอดเมื่อ ${formatDateTimeTH(data.customerPaidAt)}` : "ระบบเปิดดำเนินการจัดส่งสินค้าแล้ว"}
            </p>
          </section>
        ) : (
          <form onSubmit={onSubmitSlip} className="sb-panel space-y-4">
            <h2 className="font-display font-bold text-base">สแกน QR PromptPay เพื่อชำระเงิน</h2>
            {data.qrDataUrl && (
              <div className="flex flex-col items-center gap-2 bg-white rounded-xl p-4 text-neutral-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={data.qrDataUrl} alt="PromptPay QR" className="w-56 h-56" />
                <p className="text-sm font-bold">{data.promptpayName}</p>
                <p className="text-xs text-neutral-600">พร้อมเพย์: {data.promptpayId}</p>
                <p className="text-base font-extrabold text-pink-600">{formatBaht(data.customerTotalBaht)}</p>
              </div>
            )}

            {data.customerPaymentStatus === "SLIP_SUBMITTED" && (
              <div className="rounded-xl bg-amber-950/40 border border-amber-500/50 p-3 text-xs text-amber-200 flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                <span>ได้รับสลิปแล้ว อยู่ระหว่างรอแอดมินตรวจสอบยอดเงิน</span>
              </div>
            )}

            {data.customerPaymentStatus === "REJECTED" && data.customerSlipRejectReason && (
              <div className="rounded-xl bg-red-950/50 border border-sb-orange/50 p-3 text-xs text-sb-orange">
                สลิปก่อนหน้าไม่ผ่าน: {data.customerSlipRejectReason} (กรุณาแนบสลิปใหม่)
              </div>
            )}

            <label className="block space-y-2">
              <span className="text-xs font-semibold text-sb-mute">แนบรูปสลิปการโอนเงิน</span>
              <input type="file" accept="image/*" onChange={onPickSlip} className="sb-input text-sm" />
            </label>

            {slipBase64 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={slipBase64} alt="ตัวอย่างสลิป" className="max-h-60 rounded-lg border border-sb-line mx-auto" />
            )}

            {msg && <p className="text-sm text-sb-ok font-semibold">{msg}</p>}
            {err && <p className="text-sm text-sb-orange font-semibold">{err}</p>}

            <button type="submit" disabled={submitting || !slipBase64} className="sb-btn w-full justify-center">
              <Upload className="w-4 h-4" /> {submitting ? "กำลังตรวจสอบสลิป..." : "ยืนยันส่งสลิปชำระเงิน"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
