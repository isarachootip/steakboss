"use client";

import { useState } from "react";
import { Check, CheckCircle2, Copy, ExternalLink, Lock, XCircle } from "lucide-react";
import { formatBaht, formatDateTimeTH } from "@/lib/format";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import { QuickPoPricingReview } from "./QuickPoPricingReview";

export function QuickPoWorkflowPanel({
  order,
  canManage,
  onUpdated,
}: {
  order: PurchaseOrderDetailDto;
  canManage: boolean;
  onUpdated: (updated: PurchaseOrderDetailDto, msg: string) => void;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busySlip, setBusySlip] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (order.poMode !== "QUICK_QUOTE") return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const supplierUrl = order.supplierPricingToken ? `${origin}/po/price/${order.supplierPricingToken}` : null;
  const customerUrl = order.customerPaymentToken ? `${origin}/po/pay/${order.customerPaymentToken}` : null;

  async function copyLink(key: string, url: string) {
    await navigator.clipboard.writeText(url);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  async function reviewSlip(decision: "APPROVE" | "REJECT") {
    let rejectReason = "";
    if (decision === "REJECT") {
      const input = window.prompt("ระบุเหตุผลการปฏิเสธสลิป:", "ยอดโอนไม่ตรงหรือไม่ชัดเจน");
      if (input === null) return;
      rejectReason = input.trim();
    } else if (!window.confirm("ยืนยันรับยอดชำระเงินจากลูกค้าและเปิด PO เพื่อ Process ปกติ?")) {
      return;
    }
    setErr(null);
    setBusySlip(true);
    const res = await fetch(`/api/admin/purchase-orders/${order.id}/review-slip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, rejectReason }),
    });
    const data = (await res.json()) as { purchaseOrder?: PurchaseOrderDetailDto; error?: string };
    setBusySlip(false);
    if (!res.ok || !data.purchaseOrder) {
      setErr(data.error || "ดำเนินการตรวจสอบสลิปไม่สำเร็จ");
      return;
    }
    onUpdated(
      data.purchaseOrder,
      decision === "APPROVE"
        ? "ยืนยันชำระเงินเรียบร้อย — PO เปลี่ยนเป็นสถานะ OPEN พร้อมรับสินค้าแล้ว"
        : "ปฏิเสธสลิปแล้ว ลูกค้าสามารถส่งสลิปใหม่ผ่านลิงก์เดิมได้"
    );
  }

  return (
    <section className="no-print sb-panel space-y-4 border-indigo-500/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-300">
            Quick PO Workflow · ส่งลิงก์ขอราคา & รับชำระผ่าน LINE
          </p>
          <p className="text-sm text-sb-ink mt-0.5">
            ลูกค้า: <strong>{order.customerName}</strong>{" "}
            {order.customerPhone ? `(${order.customerPhone})` : ""} ·{" "}
            <span className="text-sb-pink2">
              {order.customerType === "CORPORATE" ? "นิติบุคคล (VAT 7%)" : "บุคคลธรรมดา (ไม่มี VAT)"}
            </span>
          </p>
        </div>
        {order.supplierPricingLockedAt && (
          <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-emerald-950 text-emerald-200 border border-emerald-700/60">
            <Lock className="w-3.5 h-3.5" /> ล็อกราคา SteakBoss แล้ว
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {supplierUrl && (
          <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-3 space-y-2">
            <p className="text-xs font-bold text-indigo-300">1. ลิงก์ให้บริษัท SteakBoss ใส่ราคา (ส่งทาง LINE)</p>
            <p className="text-xs font-mono text-sb-mute truncate">{supplierUrl}</p>
            {order.supplierSubmittedByName && (
              <p className="text-xs text-sb-ok">
                กรอกราคาล่าสุดโดย: {order.supplierSubmittedByName}{" "}
                {order.supplierSubmittedAt ? `(${formatDateTimeTH(order.supplierSubmittedAt)})` : ""}
              </p>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => copyLink("supplier", supplierUrl)} className="sb-btn-dark text-xs">
                {copiedKey === "supplier" ? <Check className="w-3.5 h-3.5 text-sb-ok" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === "supplier" ? "คัดลอกแล้ว" : "Copy ลิงก์ส่ง LINE"}
              </button>
              <a href={supplierUrl} target="_blank" rel="noreferrer" className="sb-btn-ghost text-xs inline-flex items-center gap-1">
                <ExternalLink className="w-3.5 h-3.5" /> เปิดดู
              </a>
            </div>
          </div>
        )}

        {customerUrl && (
          <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-3 space-y-2">
            <p className="text-xs font-bold text-cyan-300">2. ลิงก์ให้ลูกค้า Scan จ่ายเงิน (ส่งทาง LINE)</p>
            <p className="text-xs font-mono text-sb-mute truncate">{customerUrl}</p>
            <p className="text-xs text-sb-pink2 font-semibold">
              ยอดชำระสุทธิ: {formatBaht(order.customerTotalBaht)} (สถานะชำระ: {order.customerPaymentStatus})
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => copyLink("customer", customerUrl)} className="sb-btn-dark text-xs">
                {copiedKey === "customer" ? <Check className="w-3.5 h-3.5 text-sb-ok" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === "customer" ? "คัดลอกแล้ว" : "Copy ลิงก์ให้ลูกค้า"}
              </button>
              <a href={customerUrl} target="_blank" rel="noreferrer" className="sb-btn-ghost text-xs inline-flex items-center gap-1">
                <ExternalLink className="w-3.5 h-3.5" /> เปิดดู
              </a>
            </div>
          </div>
        )}
      </div>

      {canManage && order.status === "PRICE_SUBMITTED" && (
        <QuickPoPricingReview order={order} onApproved={onUpdated} />
      )}

      {canManage &&
        order.status === "WAITING_CUSTOMER_PAYMENT" &&
        order.customerSlipUrl &&
        order.customerPaymentStatus !== "VERIFIED" && (
          <div className="rounded-xl border border-amber-500/50 bg-amber-950/20 p-4 flex flex-wrap items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={order.customerSlipUrl}
              alt="สลิปลูกค้า"
              className="w-36 rounded-lg border border-sb-line object-contain bg-black"
            />
            <div className="flex-1 space-y-2 text-sm">
              <p className="font-bold text-amber-200">ลูกค้าแนบสลิปชำระเงินแล้ว — รอตรวจสอบ</p>
              <p className="text-xs text-sb-mute">
                ผู้ส่ง: {order.customerPaidByName || "ลูกค้า LINE"} · ยอดที่ต้องชำระ:{" "}
                <strong className="text-sb-pink2">{formatBaht(order.customerTotalBaht)}</strong>
              </p>
              {order.customerSlipRejectReason && (
                <p className="text-xs text-sb-orange">หมายเหตุระบบ: {order.customerSlipRejectReason}</p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" disabled={busySlip} onClick={() => reviewSlip("APPROVE")} className="sb-btn text-xs">
                  <CheckCircle2 className="w-4 h-4" /> อนุมัติสลิป & เปิด PO (OPEN)
                </button>
                <button type="button" disabled={busySlip} onClick={() => reviewSlip("REJECT")} className="sb-btn-dark text-xs text-sb-orange">
                  <XCircle className="w-4 h-4" /> ปฏิเสธสลิป
                </button>
              </div>
            </div>
          </div>
        )}

      {err && <p className="text-sm text-sb-orange font-semibold">{err}</p>}
    </section>
  );
}
