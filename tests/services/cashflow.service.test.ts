import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    order: { findMany: vi.fn() },
    purchaseOrder: { findMany: vi.fn() },
    operatingIncome: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    operatingExpense: { findMany: vi.fn() },
  },
}));

vi.mock("@/lib/db", () => ({ db: mockDb }));

import { exportCashflowCsv, getCashflowReport } from "@/services/cashflow.service";
import { createOperatingIncome, deleteOperatingIncome } from "@/services/income.service";

describe("cashflow & income services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds unified cashflow report combining orders, quick PO, manual income, and expenses", async () => {
    mockDb.order.findMany.mockResolvedValue([
      {
        id: "ord-1",
        orderNo: "SB-2026-001",
        channel: "LINE",
        status: "PAID",
        paymentMethod: "PROMPTPAY",
        codSettled: false,
        customerName: "คุณสมชาย",
        shippingBaht: 60,
        totalBaht: 960,
        createdAt: new Date("2026-12-22T05:00:00.000Z"),
      },
      {
        id: "ord-2",
        orderNo: "SB-2026-002",
        channel: "WEB",
        status: "PENDING_PAYMENT",
        paymentMethod: "PROMPTPAY",
        codSettled: false,
        customerName: "คุณรอโอน",
        shippingBaht: 60,
        totalBaht: 450,
        createdAt: new Date("2026-12-22T06:00:00.000Z"),
      },
    ]);

    mockDb.purchaseOrder.findMany
      .mockResolvedValueOnce([
        {
          id: "qpo-1",
          poNo: "PO-Q-001",
          status: "OPEN",
          customerName: "ร้านสเต็ก A",
          customerShippingBaht: 100,
          customerTotalBaht: 3000,
          customerPaymentStatus: "VERIFIED",
          customerPaidAt: new Date("2026-12-22T07:00:00.000Z"),
          createdAt: new Date("2026-12-22T06:30:00.000Z"),
        },
      ])
      .mockResolvedValueOnce([
        {
          id: "qpo-1",
          poNo: "PO-Q-001",
          supplierName: "โรงงานอ่างทอง",
          customerName: "ร้านสเต็ก A",
          supplierReceiptNo: "INV-9",
          status: "OPEN",
          createdAt: new Date("2026-12-22T06:30:00.000Z"),
          supplierShippingBaht: 150,
          customerShippingBaht: 100,
        },
      ]);

    mockDb.operatingIncome.findMany.mockResolvedValue([
      {
        id: "inc-1",
        incomeDate: new Date("2026-12-22T00:00:00.000Z"),
        category: "OFFLINE_SALE",
        title: "ขายหน้าร้านเงินสด",
        payerName: "ลูกค้าหน้าร้าน",
        amountBaht: 500,
        referenceNo: "CASH-01",
        note: "",
        createdById: "owner-1",
        createdByName: "Owner",
        createdAt: new Date("2026-12-22T08:00:00.000Z"),
        updatedAt: new Date("2026-12-22T08:00:00.000Z"),
      },
    ]);

    mockDb.operatingExpense.findMany.mockResolvedValue([
      {
        id: "exp-1",
        expenseDate: new Date("2026-12-22T00:00:00.000Z"),
        category: "PACKAGING",
        title: "ลังโฟม 10 ใบ",
        vendorName: "ร้านกล่อง",
        amountBaht: 250,
        receiptNo: "BOX-1",
        note: "",
        createdById: "owner-1",
        createdByName: "Owner",
        createdAt: new Date("2026-12-22T08:30:00.000Z"),
        updatedAt: new Date("2026-12-22T08:30:00.000Z"),
      },
    ]);

    const report = await getCashflowReport("30d");
    expect(report.summary.orderIncomeBaht).toBe(960);
    expect(report.summary.quickPoIncomeBaht).toBe(3000);
    expect(report.summary.manualIncomeBaht).toBe(500);
    expect(report.summary.totalIncomeBaht).toBe(4460);
    expect(report.summary.pendingReceivableBaht).toBe(450);
    expect(report.summary.totalExpenseBaht).toBe(400);
    expect(report.summary.netCashflowBaht).toBe(4060);
    expect(report.autoIncomeRows).toHaveLength(2);
  });

  it("exports unified cashflow CSV and creates/deletes operating income", async () => {
    mockDb.operatingIncome.create.mockImplementation(async ({ data }) => ({
      id: "inc-new",
      ...data,
      createdAt: new Date("2026-12-22T09:00:00.000Z"),
      updatedAt: new Date("2026-12-22T09:00:00.000Z"),
    }));

    const created = await createOperatingIncome(
      {
        incomeDate: new Date("2026-12-22T00:00:00.000Z"),
        category: "SHIPPING_EXTRA",
        title: "เก็บค่าส่งรถเย็นเพิ่ม",
        payerName: "คุณบี",
        amountBaht: 120,
        referenceNo: "SH-01",
        note: "",
      },
      { userId: "owner-1", name: "Owner" }
    );
    expect(created.id).toBe("inc-new");
    expect(created.categoryLabel).toBe("ค่าส่ง / ค่ากล่องเก็บเพิ่ม");

    mockDb.operatingIncome.findUnique.mockResolvedValue({ id: "inc-new" });
    mockDb.operatingIncome.delete.mockResolvedValue({ id: "inc-new" });
    await deleteOperatingIncome("inc-new");
    expect(mockDb.operatingIncome.delete).toHaveBeenCalledWith({ where: { id: "inc-new" } });

    mockDb.order.findMany.mockResolvedValue([]);
    mockDb.purchaseOrder.findMany.mockResolvedValue([]);
    mockDb.operatingIncome.findMany.mockResolvedValue([]);
    mockDb.operatingExpense.findMany.mockResolvedValue([]);
    const csv = await exportCashflowCsv("30d");
    expect(csv).toContain("ประเภท");
    expect(csv).toContain("รายรับ (บาท)");
    expect(csv).toContain("รายจ่าย (บาท)");
  });
});
