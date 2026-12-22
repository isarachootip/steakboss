import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    purchaseOrder: { findMany: vi.fn() },
    operatingExpense: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

vi.mock("@/lib/db", () => ({ db: mockDb }));

import {
  createOperatingExpense,
  deleteOperatingExpense,
  exportExpensesCsv,
  getExpenseReport,
} from "@/services/expense.service";

describe("expense.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds combined PO shipping and operating expense report and exports CSV", async () => {
    mockDb.purchaseOrder.findMany.mockResolvedValue([
      {
        id: "po-1",
        poNo: "PO-202612-0001",
        supplierName: "บริษัท SteakBoss",
        customerName: "คุณแหม่ม",
        supplierReceiptNo: "T02004",
        status: "PRICE_SUBMITTED",
        createdAt: new Date("2026-12-21T06:40:00.000Z"),
        supplierShippingBaht: 80,
        customerShippingBaht: 0,
      },
    ]);
    mockDb.operatingExpense.findMany.mockResolvedValue([
      {
        id: "exp-1",
        expenseDate: new Date("2026-12-22T00:00:00.000Z"),
        category: "PACKAGING",
        title: "ลังโฟม+เจลเย็น 20 ชุด",
        vendorName: "ร้านกล่องเย็น",
        amountBaht: 600,
        receiptNo: "INV-01",
        note: "",
        createdById: "admin-1",
        createdByName: "Admin",
        createdAt: new Date("2026-12-22T01:00:00.000Z"),
        updatedAt: new Date("2026-12-22T01:00:00.000Z"),
      },
    ]);

    const report = await getExpenseReport("30d");
    expect(report.summary.poShippingTotalBaht).toBe(80);
    expect(report.summary.operatingExpenseTotalBaht).toBe(600);
    expect(report.summary.combinedShippingAndBoxBaht).toBe(680);
    expect(report.summary.grandTotalExpenseBaht).toBe(680);
    expect(report.poShippingRows[0]?.netShippingCostBaht).toBe(80);

    const csv = await exportExpensesCsv("30d");
    expect(csv).toContain("ลังโฟม+เจลเย็น 20 ชุด");
    expect(csv).toContain("PO-202612-0001");
  });

  it("creates and deletes standalone operating expenses", async () => {
    mockDb.operatingExpense.create.mockImplementation(async ({ data }) => ({
      id: "exp-new",
      ...data,
      createdAt: new Date("2026-12-22T02:00:00.000Z"),
      updatedAt: new Date("2026-12-22T02:00:00.000Z"),
    }));

    const created = await createOperatingExpense(
      {
        expenseDate: new Date("2026-12-22T00:00:00.000Z"),
        category: "SHIPPING",
        title: "ค่ารถเย็น Inter Express",
        vendorName: "Inter Express",
        amountBaht: 350,
        receiptNo: "IE-99",
        note: "รอบส่งเช้า",
      },
      { userId: "admin-1", name: "Admin" }
    );
    expect(created.id).toBe("exp-new");
    expect(created.categoryLabel).toBe("ค่าขนส่ง / รถเย็น");

    mockDb.operatingExpense.findUnique.mockResolvedValue({ id: "exp-new" });
    mockDb.operatingExpense.delete.mockResolvedValue({ id: "exp-new" });
    await deleteOperatingExpense("exp-new");
    expect(mockDb.operatingExpense.delete).toHaveBeenCalledWith({ where: { id: "exp-new" } });
  });
});
