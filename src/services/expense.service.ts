import { db } from "@/lib/db";
import {
  EXPENSE_CATEGORY_LABELS,
  isExpenseCategory,
  summarizeExpenseReport,
  type ExpenseCategory,
  type ExpenseCategoryBreakdown,
  type ExpenseReportSummary,
} from "@/domain/expense";
import { roundBaht } from "@/domain/money";
import type { CreateOperatingExpenseInput } from "@/schemas/expense.schema";
import type { ReportRange } from "./report.service";

export interface PoShippingExpenseRowDto {
  id: string;
  poNo: string;
  supplierName: string;
  customerName: string;
  supplierReceiptNo: string;
  status: string;
  createdAt: string;
  supplierShippingBaht: number;
  customerShippingBaht: number;
  netShippingCostBaht: number;
}

export interface OperatingExpenseDto {
  id: string;
  expenseDate: string;
  category: ExpenseCategory;
  categoryLabel: string;
  title: string;
  vendorName: string;
  amountBaht: number;
  receiptNo: string;
  note: string;
  createdByName: string;
  createdAt: string;
}

export interface ExpenseReportDto {
  range: ReportRange;
  summary: ExpenseReportSummary;
  byCategory: ExpenseCategoryBreakdown[];
  poShippingRows: PoShippingExpenseRowDto[];
  operatingExpenses: OperatingExpenseDto[];
}

function getStartDate(range: ReportRange): Date | undefined {
  if (range === "all") return undefined;
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  return new Date(Date.now() - days * 86_400_000);
}

function mapOperatingExpense(row: {
  id: string;
  expenseDate: Date;
  category: string;
  title: string;
  vendorName: string;
  amountBaht: number;
  receiptNo: string;
  note: string;
  createdByName: string;
  createdAt: Date;
}): OperatingExpenseDto {
  const category: ExpenseCategory = isExpenseCategory(row.category)
    ? row.category
    : "OTHER";
  return {
    id: row.id,
    expenseDate: row.expenseDate.toISOString(),
    category,
    categoryLabel: EXPENSE_CATEGORY_LABELS[category],
    title: row.title,
    vendorName: row.vendorName,
    amountBaht: roundBaht(row.amountBaht),
    receiptNo: row.receiptNo,
    note: row.note,
    createdByName: row.createdByName,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getExpenseReport(
  range: ReportRange,
  dcId?: string
): Promise<ExpenseReportDto> {
  const since = getStartDate(range);

  const [poRows, opRows] = await Promise.all([
    db.purchaseOrder.findMany({
      where: {
        status: { not: "CANCELLED" },
        supplierShippingBaht: { gt: 0 },
        ...(since ? { createdAt: { gte: since } } : {}),
        ...(dcId ? { dcId } : {}),
      },
      select: {
        id: true,
        poNo: true,
        supplierName: true,
        customerName: true,
        supplierReceiptNo: true,
        status: true,
        createdAt: true,
        supplierShippingBaht: true,
        customerShippingBaht: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    db.operatingExpense.findMany({
      where: {
        ...(since ? { expenseDate: { gte: since } } : {}),
        ...(dcId ? { dcId } : {}),
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const { summary, byCategory } = summarizeExpenseReport({
    poShippings: poRows,
    operatingExpenses: opRows,
  });

  const poShippingRows: PoShippingExpenseRowDto[] = poRows.map((po) => ({
    id: po.id,
    poNo: po.poNo,
    supplierName: po.supplierName,
    customerName: po.customerName,
    supplierReceiptNo: po.supplierReceiptNo,
    status: po.status,
    createdAt: po.createdAt.toISOString(),
    supplierShippingBaht: roundBaht(po.supplierShippingBaht),
    customerShippingBaht: roundBaht(po.customerShippingBaht),
    netShippingCostBaht: roundBaht(po.supplierShippingBaht - po.customerShippingBaht),
  }));

  return {
    range,
    summary,
    byCategory,
    poShippingRows,
    operatingExpenses: opRows.map(mapOperatingExpense),
  };
}

export async function createOperatingExpense(
  input: CreateOperatingExpenseInput,
  actor: { userId: string; name: string; dcId?: string | null }
): Promise<OperatingExpenseDto> {
  const created = await db.operatingExpense.create({
    data: {
      dcId: actor.dcId ?? null,
      expenseDate: input.expenseDate,
      category: input.category,
      title: input.title,
      vendorName: input.vendorName,
      amountBaht: input.amountBaht,
      receiptNo: input.receiptNo,
      note: input.note,
      createdById: actor.userId,
      createdByName: actor.name,
    },
  });
  return mapOperatingExpense(created);
}

export async function deleteOperatingExpense(id: string, dcScope?: string): Promise<void> {
  const existing = await db.operatingExpense.findUnique({ where: { id } });
  if (!existing) throw new Error("ไม่พบรายการค่าใช้จ่ายนี้");
  if (dcScope && existing.dcId !== dcScope) {
    throw new Error("ไม่มีสิทธิ์ลบรายการค่าใช้จ่ายของศูนย์กระจายสินค้าอื่น");
  }
  await db.operatingExpense.delete({ where: { id } });
}

function csvCell(v: unknown): string {
  return `"${String(v ?? "").replace(/"/g, '""')}"`;
}

export async function exportExpensesCsv(range: ReportRange, dcId?: string): Promise<string> {
  const report = await getExpenseReport(range, dcId);
  const header = [
    "แหล่งที่มา", "วันที่", "หมวดหมู่", "รายการ", "คู่ค้า/ขนส่ง",
    "เลขที่บิล/PO", "ค่าใช้จ่าย (บาท)", "เก็บคืนจากลูกค้า (บาท)", "สุทธิร้านรับภาระ (บาท)", "หมายเหตุ",
  ];
  const opLines = report.operatingExpenses.map((e) => [
    "นอก PO", e.expenseDate.slice(0, 10), e.categoryLabel, e.title, e.vendorName,
    e.receiptNo, e.amountBaht, 0, e.amountBaht, e.note,
  ]);
  const poLines = report.poShippingRows.map((p) => [
    "จากใบ PO", p.createdAt.slice(0, 10), "ค่าส่ง/ค่ากล่อง (จากใบ PO)", `ค่าขนส่ง/ค่ากล่อง ${p.poNo}`,
    p.supplierName, p.supplierReceiptNo || p.poNo, p.supplierShippingBaht,
    p.customerShippingBaht, p.netShippingCostBaht, p.customerName ? `ลูกค้า: ${p.customerName}` : "",
  ]);
  return "\uFEFF" + [header, ...opLines, ...poLines].map((r) => r.map(csvCell).join(",")).join("\n");
}
