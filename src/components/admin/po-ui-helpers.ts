import type { PurchaseOrderStatus } from "@/domain/purchase-order";

export interface PoProductOption {
  id: string;
  sku: string;
  name: string;
  stockQty: number;
  packSize?: number;
  costBaht?: number;
  wholesalePriceBaht?: number;
  categoryId?: string;
  categoryName?: string;
  categorySortOrder?: number;
}

export const PO_STATUS_BADGE_STYLE: Record<PurchaseOrderStatus, string> = {
  WAITING_SUPPLIER_PRICE: "bg-indigo-950 text-indigo-200 border border-indigo-600/60",
  PRICE_SUBMITTED: "bg-violet-950 text-violet-200 border border-violet-500/70",
  WAITING_CUSTOMER_PAYMENT: "bg-cyan-950 text-cyan-200 border border-cyan-600/60",
  PENDING_APPROVAL: "bg-fuchsia-950 text-fuchsia-200 border border-fuchsia-600/60",
  OPEN: "bg-sky-950 text-sky-200 border border-sky-700/50",
  PARTIAL: "bg-amber-950 text-amber-200 border border-amber-700/50",
  RECEIVED: "bg-emerald-950 text-emerald-200 border border-emerald-700/50",
  SHORT_CLOSED: "bg-purple-950 text-purple-200 border border-purple-700/50",
  CANCELLED: "bg-neutral-800 text-neutral-300 border border-neutral-700",
};

export function formatDateTH(value: string | Date): string {
  return new Date(value).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "2-digit",
  });
}

export function toDateInputValue(value?: string | Date): string {
  const date = value ? new Date(value) : new Date(Date.now() + 86_400_000 * 2);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isOverduePo(status: PurchaseOrderStatus, expectedDateIso: string): boolean {
  if (status !== "OPEN" && status !== "PARTIAL") return false;
  const due = new Date(expectedDateIso);
  due.setHours(23, 59, 59, 999);
  return due.getTime() < Date.now();
}

export interface PoCustomerDisplay {
  name: string | null;
  badge: "Auto-PO" | "Quick PO" | null;
  meta: string | null;
}

function formatCustomerDisplayName(raw: string, addHonorific: boolean): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (!addHonorific || trimmed.startsWith("คุณ")) return trimmed;
  return `คุณ${trimmed}`;
}

export function resolvePoCustomerDisplay(po: {
  poMode?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  sourceOrder?: {
    orderNo: string;
    customerName: string;
    customerPhone?: string;
  } | null;
}): PoCustomerDisplay {
  if (po.sourceOrder?.customerName?.trim()) {
    return {
      name: formatCustomerDisplayName(po.sourceOrder.customerName, true),
      badge: "Auto-PO",
      meta: po.sourceOrder.orderNo,
    };
  }
  const directName = po.customerName?.trim() ?? "";
  if (directName) {
    return {
      name: formatCustomerDisplayName(directName, false),
      badge: po.poMode === "QUICK_QUOTE" ? "Quick PO" : null,
      meta: po.customerPhone?.trim() || null,
    };
  }
  return { name: null, badge: null, meta: null };
}
