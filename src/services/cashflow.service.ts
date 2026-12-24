import { db } from "@/lib/db";
import {
  isOrderRevenuePending,
  isOrderRevenueRealized,
  isQuickPoRevenuePending,
  isQuickPoRevenueRealized,
  summarizeCashflowReport,
  type CashflowSummary,
  type IncomeCategoryBreakdown,
} from "@/domain/cashflow";
import { roundBaht } from "@/domain/money";
import { getExpenseReport, type ExpenseReportDto } from "./expense.service";
import { mapOperatingIncome, type OperatingIncomeDto } from "./income.service";
import type { ReportRange } from "./report.service";

export interface AutoIncomeRowDto {
  id: string;
  source: "ORDER" | "QUICK_PO";
  referenceNo: string;
  linkHref: string;
  date: string;
  customerName: string;
  channelOrMethod: string;
  shippingBaht: number;
  amountBaht: number;
}

export interface CashflowReportDto {
  range: ReportRange;
  summary: CashflowSummary;
  incomeByCategory: IncomeCategoryBreakdown[];
  autoIncomeRows: AutoIncomeRowDto[];
  manualIncomes: OperatingIncomeDto[];
  expenses: ExpenseReportDto;
}

function getStartDate(range: ReportRange): Date | undefined {
  if (range === "all") return undefined;
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  return new Date(Date.now() - days * 86_400_000);
}

export async function getCashflowReport(
  range: ReportRange,
  dcId?: string
): Promise<CashflowReportDto> {
  const since = getStartDate(range);

  const [orders, quickPos, manualRows, expenseReport] = await Promise.all([
    db.order.findMany({
      where: {
        status: { notIn: ["CANCELLED", "PENDING_APPROVAL"] },
        ...(since ? { createdAt: { gte: since } } : {}),
        ...(dcId ? { dcId } : {}),
      },
      select: {
        id: true,
        orderNo: true,
        channel: true,
        status: true,
        paymentMethod: true,
        codSettled: true,
        customerName: true,
        shippingBaht: true,
        totalBaht: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    db.purchaseOrder.findMany({
      where: {
        poMode: "QUICK_QUOTE",
        status: { not: "CANCELLED" },
        customerTotalBaht: { gt: 0 },
        ...(since ? { createdAt: { gte: since } } : {}),
        ...(dcId ? { dcId } : {}),
      },
      select: {
        id: true,
        poNo: true,
        status: true,
        customerName: true,
        customerShippingBaht: true,
        customerTotalBaht: true,
        customerPaymentStatus: true,
        customerPaidAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    db.operatingIncome.findMany({
      where: {
        ...(since ? { incomeDate: { gte: since } } : {}),
        ...(dcId ? { dcId } : {}),
      },
      orderBy: [{ incomeDate: "desc" }, { createdAt: "desc" }],
    }),
    getExpenseReport(range, dcId),
  ]);

  const realizedOrders = orders.filter(isOrderRevenueRealized);
  const pendingOrders = orders.filter(isOrderRevenuePending);
  const realizedQuickPos = quickPos.filter(isQuickPoRevenueRealized);
  const pendingQuickPos = quickPos.filter(isQuickPoRevenuePending);

  const { summary, incomeByCategory } = summarizeCashflowReport({
    realizedOrderTotals: realizedOrders.map((o) => o.totalBaht),
    realizedQuickPoTotals: realizedQuickPos.map((po) => po.customerTotalBaht),
    pendingReceivableTotals: [
      ...pendingOrders.map((o) => o.totalBaht),
      ...pendingQuickPos.map((po) => po.customerTotalBaht),
    ],
    manualIncomes: manualRows,
    expenseSummary: expenseReport.summary,
  });

  const autoIncomeRows: AutoIncomeRowDto[] = [
    ...realizedOrders.map((o) => ({
      id: o.id,
      source: "ORDER" as const,
      referenceNo: o.orderNo,
      linkHref: `/admin/orders?q=${encodeURIComponent(o.orderNo)}`,
      date: o.createdAt.toISOString(),
      customerName: o.customerName,
      channelOrMethod: `${o.channel} · ${o.paymentMethod === "COD" ? "COD รับยอดแล้ว" : "PromptPay"}`,
      shippingBaht: roundBaht(o.shippingBaht),
      amountBaht: roundBaht(o.totalBaht),
    })),
    ...realizedQuickPos.map((po) => ({
      id: po.id,
      source: "QUICK_PO" as const,
      referenceNo: po.poNo,
      linkHref: `/admin/purchase-orders/${po.id}`,
      date: (po.customerPaidAt ?? po.createdAt).toISOString(),
      customerName: po.customerName || "ลูกค้า Quick PO",
      channelOrMethod: "Quick PO · โอนแล้ว",
      shippingBaht: roundBaht(po.customerShippingBaht),
      amountBaht: roundBaht(po.customerTotalBaht),
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));

  return {
    range,
    summary,
    incomeByCategory,
    autoIncomeRows,
    manualIncomes: manualRows.map(mapOperatingIncome),
    expenses: expenseReport,
  };
}

function csvCell(v: unknown): string {
  return `"${String(v ?? "").replace(/"/g, '""')}"`;
}

export async function exportCashflowCsv(range: ReportRange, dcId?: string): Promise<string> {
  const report = await getCashflowReport(range, dcId);
  const header = [
    "ประเภท", "แหล่งที่มา", "วันที่", "หมวดหมู่", "รายการ",
    "ลูกค้า/คู่ค้า", "เลขที่อ้างอิง", "รายรับ (บาท)", "รายจ่าย (บาท)", "หมายเหตุ",
  ];

  const autoInc = report.autoIncomeRows.map((r) => [
    "รายรับ", r.source === "ORDER" ? "ออเดอร์อัตโนมัติ" : "Quick PO อัตโนมัติ",
    r.date.slice(0, 10), r.source === "ORDER" ? "รายรับจากออเดอร์" : "รายรับจาก Quick PO",
    `${r.referenceNo} (${r.channelOrMethod})`, r.customerName, r.referenceNo,
    r.amountBaht, 0, r.shippingBaht > 0 ? `รวมค่าส่งลูกค้า ${r.shippingBaht} บาท` : "",
  ]);
  const manualInc = report.manualIncomes.map((i) => [
    "รายรับ", "บันทึกรายรับเอง", i.incomeDate.slice(0, 10), i.categoryLabel,
    i.title, i.payerName, i.referenceNo, i.amountBaht, 0, i.note,
  ]);
  const opExp = report.expenses.operatingExpenses.map((e) => [
    "รายจ่าย", "บันทึกรายจ่ายเอง", e.expenseDate.slice(0, 10), e.categoryLabel,
    e.title, e.vendorName, e.receiptNo, 0, e.amountBaht, e.note,
  ]);
  const poExp = report.expenses.poShippingRows.map((p) => [
    "รายจ่าย", "ค่าส่ง/กล่องจาก PO", p.createdAt.slice(0, 10), "ค่าส่ง/ค่ากล่อง (จากใบ PO)",
    `ค่าขนส่ง/ค่ากล่อง ${p.poNo}`, p.supplierName, p.supplierReceiptNo || p.poNo,
    0, p.supplierShippingBaht, p.customerName ? `ลูกค้า: ${p.customerName}` : "",
  ]);

  return (
    "\uFEFF" +
    [header, ...autoInc, ...manualInc, ...opExp, ...poExp]
      .map((row) => row.map(csvCell).join(","))
      .join("\n")
  );
}
