import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    category: { findMany: vi.fn() },
    product: { findMany: vi.fn() },
    dcProductStock: { findMany: vi.fn() },
    stockMovement: {
      findMany: vi.fn(),
      groupBy: vi.fn(),
    },
  },
}));

vi.mock("@/lib/db", () => ({ db: mockDb }));

import { getStockMovementReport } from "@/services/stock-movement-report.service";

describe("stock-movement-report service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.category.findMany.mockResolvedValue([
      { id: "cat-1", name: "สเต๊กหมู" },
      { id: "cat-2", name: "สเต๊กเนื้อ" },
    ]);
  });

  it("computes DC-scoped opening/in/out/closing accurately for a custom date range", async () => {
    mockDb.product.findMany.mockResolvedValue([
      {
        id: "prod-1",
        sku: "SB-KP",
        name: "สเต๊กหมูคุโรบูตะ",
        stockQty: 999,
        lowStockThreshold: 10,
        isActive: true,
        categoryId: "cat-1",
        category: { name: "สเต๊กหมู" },
      },
    ]);
    mockDb.dcProductStock.findMany.mockResolvedValue([
      { productId: "prod-1", stockQty: 50, lowStockThreshold: 12 },
    ]);
    mockDb.stockMovement.findMany.mockResolvedValue([
      {
        productId: "prod-1",
        deltaQty: 20,
        type: "RESTOCK",
        purchaseOrderNo: "PO-001",
        goodsReceiptNo: "GRN-001",
        orderNo: null,
      },
      {
        productId: "prod-1",
        deltaQty: -5,
        type: "DEDUCT",
        purchaseOrderNo: null,
        goodsReceiptNo: null,
        orderNo: "SB-001",
      },
      {
        productId: "prod-1",
        deltaQty: 3,
        type: "ADJUST_IN",
        purchaseOrderNo: null,
        goodsReceiptNo: null,
        orderNo: null,
      },
    ]);
    mockDb.stockMovement.groupBy.mockResolvedValue([
      { productId: "prod-1", _sum: { deltaQty: -4 } },
    ]);

    const report = await getStockMovementReport({
      range: "custom",
      from: "2026-12-01",
      to: "2026-12-15",
      dcId: "dc-bkk",
      search: "SB-KP",
      onlyMoved: true,
    });

    expect(mockDb.dcProductStock.findMany).toHaveBeenCalledWith({
      where: { dcId: "dc-bkk", productId: { in: ["prod-1"] } },
      select: { productId: true, stockQty: true, lowStockThreshold: true },
    });
    expect(mockDb.stockMovement.groupBy).toHaveBeenCalledTimes(1);

    expect(report.range).toBe("custom");
    expect(report.dcId).toBe("dc-bkk");
    expect(report.categories).toHaveLength(2);
    expect(report.rows).toHaveLength(1);

    const row = report.rows[0]!;
    // currentStock (DC) = 50, afterWindow delta = -4 => closingStock = 54
    // netDelta in window = +20 - 5 + 3 = +18 => openingStock = 54 - 18 = 36
    expect(row.closingStock).toBe(54);
    expect(row.openingStock).toBe(36);
    expect(row.poIn).toBe(20);
    expect(row.orderOut).toBe(5);
    expect(row.adjustIn).toBe(3);
    expect(row.netDelta).toBe(18);
    expect(row.lowStockThreshold).toBe(12);
    expect(row.isLowStock).toBe(false);
  });

  it("uses Product.stockQty and skips DC/after-window queries for global quick range", async () => {
    mockDb.product.findMany.mockResolvedValue([
      {
        id: "prod-1",
        sku: "SB-KP",
        name: "สเต๊กหมูคุโรบูตะ",
        stockQty: 8,
        lowStockThreshold: 10,
        isActive: true,
        categoryId: "cat-1",
        category: { name: "สเต๊กหมู" },
      },
    ]);
    mockDb.stockMovement.findMany.mockResolvedValue([]);

    const report = await getStockMovementReport({ range: "30d" });

    expect(mockDb.dcProductStock.findMany).not.toHaveBeenCalled();
    expect(mockDb.stockMovement.groupBy).not.toHaveBeenCalled();
    expect(report.rows[0]?.openingStock).toBe(8);
    expect(report.rows[0]?.closingStock).toBe(8);
    expect(report.rows[0]?.isLowStock).toBe(true);
  });

  it("returns an empty report cleanly when no products match filters", async () => {
    mockDb.product.findMany.mockResolvedValue([]);

    const report = await getStockMovementReport({
      range: "7d",
      search: "NOT-FOUND",
    });

    expect(mockDb.stockMovement.findMany).not.toHaveBeenCalled();
    expect(report.rows).toEqual([]);
    expect(report.totals.productCount).toBe(0);
  });
});
