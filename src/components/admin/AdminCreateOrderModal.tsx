"use client";

import { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { AdminModalShell } from "./AdminModalShell";
import {
  AdminOrderCreatedCard,
  AdminOrderQuoteBox,
  type AdminCreatedOrderResult,
  type AdminOrderQuotePreview,
} from "./AdminCreateOrderSummary";
import {
  AdminOrderCustomerPicker,
  type AdminOrderCustomerDraft,
  type CrmCustomerOption,
} from "./AdminOrderCustomerPicker";
import {
  AdminOrderItemsPicker,
  type AdminCatalogProductOption,
  type AdminOrderCategoryInput,
  type AdminOrderDraftLine,
} from "./AdminOrderItemsPicker";
import type { PromotionDto } from "@/domain/promotion-types";

const INITIAL_CUSTOMER: AdminOrderCustomerDraft = {
  customerUserId: null,
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  deliveryMethod: "COLD_CHAIN",
  addressText: "",
  postalCode: "",
  channel: "LINE",
  isWholesalePricing: false,
};

export function AdminCreateOrderModal({
  dcId,
  onClose,
  onCreated,
}: {
  dcId?: string;
  onClose: () => void;
  onCreated: (orderNo: string) => Promise<void>;
}) {
  const [customers, setCustomers] = useState<CrmCustomerOption[]>([]);
  const [products, setProducts] = useState<AdminCatalogProductOption[]>([]);
  const [categories, setCategories] = useState<AdminOrderCategoryInput[]>([]);
  const [promotions, setPromotions] = useState<PromotionDto[]>([]);
  const [customer, setCustomer] = useState<AdminOrderCustomerDraft>(INITIAL_CUSTOMER);
  const [lines, setLines] = useState<AdminOrderDraftLine[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [note, setNote] = useState("");
  const [quote, setQuote] = useState<AdminOrderQuotePreview | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<AdminCreatedOrderResult | null>(null);

  useEffect(() => {
    const qs = dcId ? `?dcId=${encodeURIComponent(dcId)}` : "";
    Promise.all([
      fetch(`/api/admin/customers${qs}`).then((r) => (r.ok ? r.json() : { customers: [] })),
      fetch("/api/store/catalog").then((r) => (r.ok ? r.json() : { products: [], categories: [] })),
      fetch("/api/admin/promotions").then((r) => (r.ok ? r.json() : { promotions: [] })),
    ])
      .then(([cData, pData, prData]) => {
        const catalog = pData as { products?: AdminCatalogProductOption[]; categories?: AdminOrderCategoryInput[] };
        setCustomers((cData as { customers?: CrmCustomerOption[] }).customers ?? []);
        setProducts(catalog.products ?? []);
        setCategories(catalog.categories ?? []);
        setPromotions((prData as { promotions?: PromotionDto[] }).promotions ?? []);
      })
      .catch(() => {});
  }, [dcId]);

  useEffect(() => {
    if (lines.length === 0) {
      setQuote(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/store/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: lines,
            deliveryMethod: customer.deliveryMethod,
            postalCode: customer.postalCode,
            paymentMethod: "PROMPTPAY",
            couponCode,
            isWholesaleRole: customer.isWholesalePricing,
          }),
        });
        if (res.ok) setQuote((await res.json()) as AdminOrderQuotePreview);
      } catch {}
    }, 220);
    return () => clearTimeout(timer);
  }, [lines, customer.deliveryMethod, customer.postalCode, customer.isWholesalePricing, couponCode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (lines.length === 0) {
      setError("กรุณาเลือกสินค้าอย่างน้อย 1 รายการ");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...customer,
          items: lines,
          paymentMethod: "PROMPTPAY",
          couponCode,
          note,
          ...(dcId ? { dcId } : {}),
        }),
      });
      const data = (await res.json()) as Partial<AdminCreatedOrderResult> & { error?: string };
      if (!res.ok || !data.orderNo) throw new Error(data.error || "สร้างคำสั่งซื้อไม่สำเร็จ");
      setCreated({
        orderNo: data.orderNo,
        totalBaht: data.totalBaht ?? 0,
        payPath: data.payPath ?? `/orders/${data.orderNo}/pay`,
        shareMessage: data.shareMessage ?? "",
      });
      await onCreated(data.orderNo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "สร้างคำสั่งซื้อไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setCreated(null); setCustomer(INITIAL_CUSTOMER); setLines([]); setCouponCode(""); setNote(""); setQuote(null);
  }

  return (
    <AdminModalShell
      title="คีย์คำสั่งซื้อแทนลูกค้า"
      onClose={onClose}
      disableClose={submitting}
      panelClassName="max-w-3xl max-h-[90dvh] overflow-y-auto space-y-4"
    >
      {created ? (
        <AdminOrderCreatedCard created={created} onCreateAnother={resetForm} onClose={onClose} />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <AdminOrderCustomerPicker
            customers={customers}
            value={customer}
            onChange={(patch) => setCustomer((prev) => ({ ...prev, ...patch }))}
          />
          <AdminOrderItemsPicker
            products={products}
            categories={categories}
            promotions={promotions}
            lines={lines}
            onChange={setLines}
          />
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="โค้ดส่วนลด / คูปอง (ถ้ามี)"
              className="sb-input min-h-[38px] text-xs"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="หมายเหตุถึงทีมแพ็ค / ลูกค้า"
              className="sb-input min-h-[38px] text-xs"
            />
          </div>
          {quote && <AdminOrderQuoteBox quote={quote} />}
          {error && (
            <div className="rounded-xl bg-red-950/50 border border-red-700/60 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={submitting} className="sb-btn-ghost min-h-[42px] text-xs">
              ยกเลิก
            </button>
            <button type="submit" disabled={submitting} className="sb-btn min-h-[42px] text-sm">
              <Send className="w-4 h-4" />
              {submitting ? "กำลังสร้างออเดอร์..." : "สร้างคำสั่งซื้อ & รับลิงก์ชำระเงิน"}
            </button>
          </div>
        </form>
      )}
    </AdminModalShell>
  );
}
