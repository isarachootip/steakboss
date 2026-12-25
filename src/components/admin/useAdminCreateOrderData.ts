"use client";

import { useEffect, useState } from "react";
import type { PromotionDto } from "@/domain/promotion-types";
import type { AdminOrderQuotePreview } from "./AdminCreateOrderSummary";
import type { AdminOrderCustomerDraft, CrmCustomerOption } from "./AdminOrderCustomerPicker";
import type {
  AdminCatalogProductOption,
  AdminOrderCategoryInput,
  AdminOrderDraftLine,
} from "./AdminOrderItemsPicker";

export function useAdminCreateOrderData(params: {
  dcId?: string;
  lines: readonly AdminOrderDraftLine[];
  customer: AdminOrderCustomerDraft;
  couponCode: string;
}) {
  const { dcId, lines, customer, couponCode } = params;
  const [customers, setCustomers] = useState<CrmCustomerOption[]>([]);
  const [products, setProducts] = useState<AdminCatalogProductOption[]>([]);
  const [categories, setCategories] = useState<AdminOrderCategoryInput[]>([]);
  const [promotions, setPromotions] = useState<PromotionDto[]>([]);
  const [quote, setQuote] = useState<AdminOrderQuotePreview | null>(null);

  useEffect(() => {
    const qs = dcId ? `?dcId=${encodeURIComponent(dcId)}` : "";
    Promise.all([
      fetch(`/api/admin/customers${qs}`).then((r) => (r.ok ? r.json() : { customers: [] })),
      fetch("/api/store/catalog").then((r) => (r.ok ? r.json() : { products: [], categories: [] })),
      fetch("/api/admin/promotions").then((r) => (r.ok ? r.json() : { promotions: [] })),
    ])
      .then(([cData, pData, prData]) => {
        const catalog = pData as {
          products?: AdminCatalogProductOption[];
          categories?: AdminOrderCategoryInput[];
        };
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

  return { customers, products, categories, promotions, quote, setQuote };
}
