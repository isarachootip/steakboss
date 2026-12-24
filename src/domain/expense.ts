import { roundBaht } from "./money";

export const EXPENSE_CATEGORIES = [
  "SHIPPING",
  "PACKAGING",
  "MARKETING",
  "UTILITIES",
  "PAYROLL",
  "COMMISSION",
  "OTHER",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  SHIPPING: "ค่าขนส่ง / รถเย็น",
  PACKAGING: "ค่ากล่อง / ลังโฟม / แพ็คเกจ",
  MARKETING: "ค่าการตลาด / โฆษณา",
  UTILITIES: "ค่าน้ำ-ไฟ / ค่าเช่า / คลัง",
  PAYROLL: "ค่าแรง / เงินเดือน",
  COMMISSION: "ค่าคอมมิชชันตัวแทน (SA)",
  OTHER: "ค่าใช้จ่ายอื่นๆ",
};

export type ExpenseReportCategoryKey = ExpenseCategory | "PO_SHIPPING";

export const EXPENSE_REPORT_CATEGORY_LABELS: Record<ExpenseReportCategoryKey, string> = {
  PO_SHIPPING: "ค่าส่ง/ค่ากล่อง (จากใบ PO)",
  ...EXPENSE_CATEGORY_LABELS,
};

export function isExpenseCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

export interface PoShippingExpenseInput {
  supplierShippingBaht: number;
  customerShippingBaht: number;
}

export interface OperatingExpenseInput {
  category: string;
  amountBaht: number;
}

export interface ExpenseCategoryBreakdown {
  category: ExpenseReportCategoryKey;
  label: string;
  totalBaht: number;
  count: number;
}

export interface ExpenseReportSummary {
  poShippingCount: number;
  poShippingTotalBaht: number;
  poCustomerShippingRecoveredBaht: number;
  poNetShippingCostBaht: number;
  operatingExpenseCount: number;
  operatingExpenseTotalBaht: number;
  operatingShippingAndPackagingBaht: number;
  combinedShippingAndBoxBaht: number;
  grandTotalExpenseBaht: number;
}

export function summarizeExpenseReport(params: {
  poShippings: ReadonlyArray<PoShippingExpenseInput>;
  operatingExpenses: ReadonlyArray<OperatingExpenseInput>;
}): {
  summary: ExpenseReportSummary;
  byCategory: ExpenseCategoryBreakdown[];
} {
  let poShippingTotalBaht = 0;
  let poCustomerShippingRecoveredBaht = 0;

  for (const po of params.poShippings) {
    poShippingTotalBaht = roundBaht(
      poShippingTotalBaht + Math.max(0, po.supplierShippingBaht || 0)
    );
    poCustomerShippingRecoveredBaht = roundBaht(
      poCustomerShippingRecoveredBaht + Math.max(0, po.customerShippingBaht || 0)
    );
  }

  const poNetShippingCostBaht = roundBaht(
    poShippingTotalBaht - poCustomerShippingRecoveredBaht
  );

  const catTotals = new Map<ExpenseReportCategoryKey, { totalBaht: number; count: number }>();
  if (params.poShippings.length > 0 && poShippingTotalBaht > 0) {
    catTotals.set("PO_SHIPPING", {
      totalBaht: poShippingTotalBaht,
      count: params.poShippings.length,
    });
  }

  let operatingExpenseTotalBaht = 0;
  let operatingShippingAndPackagingBaht = 0;

  for (const exp of params.operatingExpenses) {
    const amount = roundBaht(Math.max(0, exp.amountBaht || 0));
    const key: ExpenseCategory = isExpenseCategory(exp.category) ? exp.category : "OTHER";
    operatingExpenseTotalBaht = roundBaht(operatingExpenseTotalBaht + amount);
    if (key === "SHIPPING" || key === "PACKAGING") {
      operatingShippingAndPackagingBaht = roundBaht(
        operatingShippingAndPackagingBaht + amount
      );
    }
    const prev = catTotals.get(key) ?? { totalBaht: 0, count: 0 };
    catTotals.set(key, {
      totalBaht: roundBaht(prev.totalBaht + amount),
      count: prev.count + 1,
    });
  }

  const combinedShippingAndBoxBaht = roundBaht(
    poShippingTotalBaht + operatingShippingAndPackagingBaht
  );
  const grandTotalExpenseBaht = roundBaht(
    poShippingTotalBaht + operatingExpenseTotalBaht
  );

  const byCategory: ExpenseCategoryBreakdown[] = Array.from(catTotals.entries())
    .map(([category, stats]) => ({
      category,
      label: EXPENSE_REPORT_CATEGORY_LABELS[category],
      totalBaht: stats.totalBaht,
      count: stats.count,
    }))
    .sort((a, b) => b.totalBaht - a.totalBaht);

  return {
    summary: {
      poShippingCount: params.poShippings.length,
      poShippingTotalBaht,
      poCustomerShippingRecoveredBaht,
      poNetShippingCostBaht,
      operatingExpenseCount: params.operatingExpenses.length,
      operatingExpenseTotalBaht,
      operatingShippingAndPackagingBaht,
      combinedShippingAndBoxBaht,
      grandTotalExpenseBaht,
    },
    byCategory,
  };
}
