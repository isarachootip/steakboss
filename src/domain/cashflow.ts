import { roundBaht } from "./money";
import type { ExpenseReportSummary } from "./expense";

export const INCOME_CATEGORIES = [
  "OFFLINE_SALE",
  "WHOLESALE",
  "SHIPPING_EXTRA",
  "REFUND_IN",
  "OTHER",
] as const;

export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];

export const INCOME_CATEGORY_LABELS: Record<IncomeCategory, string> = {
  OFFLINE_SALE: "ขายหน้าร้าน / ขายสดนอกระบบ",
  WHOLESALE: "ขายส่ง / ลูกค้าร้านอาหาร",
  SHIPPING_EXTRA: "ค่าส่ง / ค่ากล่องเก็บเพิ่ม",
  REFUND_IN: "เงินคืน / ส่วนลดจากซัพพลายเออร์",
  OTHER: "รายรับอื่นๆ",
};

export type IncomeReportCategoryKey =
  | IncomeCategory
  | "ORDER_REVENUE"
  | "QUICK_PO_REVENUE";

export const INCOME_REPORT_CATEGORY_LABELS: Record<IncomeReportCategoryKey, string> = {
  ORDER_REVENUE: "รายรับจากออเดอร์ (รับเงินแล้ว)",
  QUICK_PO_REVENUE: "รายรับจาก Quick PO (โอนแล้ว)",
  ...INCOME_CATEGORY_LABELS,
};

export function isIncomeCategory(value: string): value is IncomeCategory {
  return (INCOME_CATEGORIES as readonly string[]).includes(value);
}

const PAID_PROMPTPAY_STATUSES = new Set(["PAID", "PACKING", "SHIPPED", "DELIVERED"]);

export interface OrderIncomeCandidate {
  status: string;
  paymentMethod: string;
  codSettled: boolean;
  totalBaht: number;
}

export function isOrderRevenueRealized(order: OrderIncomeCandidate): boolean {
  if (order.status === "CANCELLED" || order.status === "PENDING_APPROVAL") {
    return false;
  }
  if (order.paymentMethod === "COD") {
    return order.codSettled;
  }
  return PAID_PROMPTPAY_STATUSES.has(order.status);
}

export function isOrderRevenuePending(order: OrderIncomeCandidate): boolean {
  if (order.status === "CANCELLED" || order.status === "PENDING_APPROVAL") {
    return false;
  }
  return !isOrderRevenueRealized(order);
}

export interface QuickPoIncomeCandidate {
  status: string;
  customerPaymentStatus: string;
  customerTotalBaht: number;
}

export function isQuickPoRevenueRealized(po: QuickPoIncomeCandidate): boolean {
  return (
    po.status !== "CANCELLED" &&
    po.customerPaymentStatus === "VERIFIED" &&
    po.customerTotalBaht > 0
  );
}

export function isQuickPoRevenuePending(po: QuickPoIncomeCandidate): boolean {
  return (
    po.status !== "CANCELLED" &&
    (po.customerPaymentStatus === "PENDING" ||
      po.customerPaymentStatus === "SLIP_SUBMITTED") &&
    po.customerTotalBaht > 0
  );
}

export interface OperatingIncomeInput {
  category: string;
  amountBaht: number;
}

export interface IncomeCategoryBreakdown {
  category: IncomeReportCategoryKey;
  label: string;
  totalBaht: number;
  count: number;
}

export interface CashflowSummary {
  orderIncomeCount: number;
  orderIncomeBaht: number;
  quickPoIncomeCount: number;
  quickPoIncomeBaht: number;
  manualIncomeCount: number;
  manualIncomeBaht: number;
  totalIncomeBaht: number;
  pendingReceivableCount: number;
  pendingReceivableBaht: number;
  totalExpenseBaht: number;
  combinedShippingAndBoxBaht: number;
  netCashflowBaht: number;
}

export function summarizeCashflowReport(params: {
  realizedOrderTotals: ReadonlyArray<number>;
  realizedQuickPoTotals: ReadonlyArray<number>;
  pendingReceivableTotals: ReadonlyArray<number>;
  manualIncomes: ReadonlyArray<OperatingIncomeInput>;
  expenseSummary: ExpenseReportSummary;
}): {
  summary: CashflowSummary;
  incomeByCategory: IncomeCategoryBreakdown[];
} {
  let orderIncomeBaht = 0;
  for (const amt of params.realizedOrderTotals) {
    orderIncomeBaht = roundBaht(orderIncomeBaht + Math.max(0, amt || 0));
  }

  let quickPoIncomeBaht = 0;
  for (const amt of params.realizedQuickPoTotals) {
    quickPoIncomeBaht = roundBaht(quickPoIncomeBaht + Math.max(0, amt || 0));
  }

  let pendingReceivableBaht = 0;
  for (const amt of params.pendingReceivableTotals) {
    pendingReceivableBaht = roundBaht(pendingReceivableBaht + Math.max(0, amt || 0));
  }

  const catTotals = new Map<
    IncomeReportCategoryKey,
    { totalBaht: number; count: number }
  >();

  if (params.realizedOrderTotals.length > 0 && orderIncomeBaht > 0) {
    catTotals.set("ORDER_REVENUE", {
      totalBaht: orderIncomeBaht,
      count: params.realizedOrderTotals.length,
    });
  }
  if (params.realizedQuickPoTotals.length > 0 && quickPoIncomeBaht > 0) {
    catTotals.set("QUICK_PO_REVENUE", {
      totalBaht: quickPoIncomeBaht,
      count: params.realizedQuickPoTotals.length,
    });
  }

  let manualIncomeBaht = 0;
  for (const inc of params.manualIncomes) {
    const amount = roundBaht(Math.max(0, inc.amountBaht || 0));
    const key: IncomeCategory = isIncomeCategory(inc.category) ? inc.category : "OTHER";
    manualIncomeBaht = roundBaht(manualIncomeBaht + amount);
    const prev = catTotals.get(key) ?? { totalBaht: 0, count: 0 };
    catTotals.set(key, {
      totalBaht: roundBaht(prev.totalBaht + amount),
      count: prev.count + 1,
    });
  }

  const totalIncomeBaht = roundBaht(orderIncomeBaht + quickPoIncomeBaht + manualIncomeBaht);
  const totalExpenseBaht = roundBaht(params.expenseSummary.grandTotalExpenseBaht);
  const netCashflowBaht = roundBaht(totalIncomeBaht - totalExpenseBaht);

  const incomeByCategory: IncomeCategoryBreakdown[] = Array.from(catTotals.entries())
    .map(([category, stats]) => ({
      category,
      label: INCOME_REPORT_CATEGORY_LABELS[category],
      totalBaht: stats.totalBaht,
      count: stats.count,
    }))
    .sort((a, b) => b.totalBaht - a.totalBaht);

  return {
    summary: {
      orderIncomeCount: params.realizedOrderTotals.length,
      orderIncomeBaht,
      quickPoIncomeCount: params.realizedQuickPoTotals.length,
      quickPoIncomeBaht,
      manualIncomeCount: params.manualIncomes.length,
      manualIncomeBaht,
      totalIncomeBaht,
      pendingReceivableCount: params.pendingReceivableTotals.length,
      pendingReceivableBaht,
      totalExpenseBaht,
      combinedShippingAndBoxBaht: params.expenseSummary.combinedShippingAndBoxBaht,
      netCashflowBaht,
    },
    incomeByCategory,
  };
}
