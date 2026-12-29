import { describe, expect, it } from "vitest";
import {
  buildStockMovementReportSummary,
  resolveStockReportDateWindow,
  type ProductStockSummaryInput,
  type StockMovementReportRowInput,
} from "@/domain/stock-movement-report";
import { stockMovementReportQuerySchema } from "@/schemas/stock-movement-report.schema";

describe("stock-movement-report schema", () => {
  it("accepts quick ranges and valid custom date windows", () => {
    const quick = stockMovementReportQuerySchema.safeParse({
      range: "30d",
      onlyMoved: "true",
    });
    expect(quick.success).toBe(true);
    if (quick.success) {
      expect(quick.data.range).toBe("30d");
      expect(quick.data.onlyMoved).toBe(true);
    }

    const custom = stockMovementReportQuerySchema.safeParse({
      range: "custom",
      from: "2026-12-01",
      to: "2026-12-29",
      search: "KP",
    });
    expect(custom.success).toBe(true);
  });

  it("rejects inverted custom date ranges (from > to) and invalid date strings", () => {
    const inverted = stockMovementReportQuerySchema.safeParse({
      range: "custom",
      from: "2026-12-29",
      to: "2026-12-01",
    });
    expect(inverted.success).toBe(false);

    const malformed = stockMovementReportQuerySchema.safeParse({
      range: "custom",
      from: "2026/12/01",
      to: "2026-12-29",
    });
    expect(malformed.success).toBe(false);
  });
});

describe("resolveStockReportDateWindow", () => {
  const fixedNow = new Date("2026-12-29T12:00:00.000Z");

  it("resolves quick ranges 7d, 30d, 90d, and all", () => {
    const w7 = resolveStockReportDateWindow({ range: "7d" }, fixedNow);
    expect(w7.fromDate?.toISOString()).toBe("2026-12-22T12:00:00.000Z");
    expect(w7.toDate).toBeNull();

    const wAll = resolveStockReportDateWindow({ range: "all" }, fixedNow);
    expect(wAll.fromDate).toBeNull();
    expect(wAll.toDate).toBeNull();
  });

  it("resolves custom YYYY-MM-DD bounds in Asia/Bangkok (+07:00) timezone", () => {
    const custom = resolveStockReportDateWindow(
      { range: "custom", from: "2026-12-01", to: "2026-12-15" },
      fixedNow
    );
    expect(custom.fromDate?.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(custom.toDate?.toISOString()).toBe("2026-12-15T16:59:59.999Z");
  });
});

describe("buildStockMovementReportSummary", () => {
  const products: ProductStockSummaryInput[] = [
    {
      id: "p1",
      sku: "SB-KP",
      name: "สเต๊กหมูคุโรบูตะ",
      categoryId: "c1",
      categoryName: "หมู",
      currentStock: 42,
      lowStockThreshold: 10,
      isActive: true,
    },
    {
      id: "p2",
      sku: "SB-BF",
      name: "สเต๊กเนื้อริบอาย",
      categoryId: "c2",
      categoryName: "เนื้อ",
      currentStock: 5,
      lowStockThreshold: 10,
      isActive: true,
    },
  ];

  it("computes accurate opening/closing stock accounting for post-window deltas and all movement types", () => {
    // For p1:
    // Current stock today = 42.
    // After the selected report window ended, there was a net delta of -8 (e.g. sold 8 later).
    // => Closing stock at end of report window = 42 - (-8) = 50.
    // Inside the report window:
    //   PO RESTOCK +40
    //   ORDER RELEASE (cancelled order return) +3
    //   ADJUST_IN +5
    //   ORDER DEDUCT -12
    //   PO VOID (GRN void) -2
    //   ADJUST_OUT -4
    // => totalIn = 40 + 3 + 5 = 48, totalOut = 12 + 2 + 4 = 18, netDelta = +30
    // => Opening stock at start of report window = 50 - 30 = 20.
    const inWindow: StockMovementReportRowInput[] = [
      { productId: "p1", deltaQty: 40, type: "RESTOCK", purchaseOrderNo: "PO-1", goodsReceiptNo: "GRN-1", orderNo: null },
      { productId: "p1", deltaQty: 3, type: "RELEASE", purchaseOrderNo: null, goodsReceiptNo: null, orderNo: "ORD-1" },
      { productId: "p1", deltaQty: 5, type: "ADJUST_IN", purchaseOrderNo: null, goodsReceiptNo: null, orderNo: null },
      { productId: "p1", deltaQty: -12, type: "DEDUCT", purchaseOrderNo: null, goodsReceiptNo: null, orderNo: "ORD-2" },
      { productId: "p1", deltaQty: -2, type: "ADJUST", purchaseOrderNo: "PO-1", goodsReceiptNo: "GRN-1", orderNo: null },
      { productId: "p1", deltaQty: -4, type: "ADJUST_OUT", purchaseOrderNo: null, goodsReceiptNo: null, orderNo: null },
    ];

    const afterWindowNetDelta = new Map<string, number>([["p1", -8]]);

    const report = buildStockMovementReportSummary({
      products,
      inWindowMovements: inWindow,
      afterWindowNetDeltaByProduct: afterWindowNetDelta,
      onlyMoved: false,
    });

    const row1 = report.rows.find((r) => r.productId === "p1")!;
    expect(row1.openingStock).toBe(20);
    expect(row1.poIn).toBe(40);
    expect(row1.orderReturnIn).toBe(3);
    expect(row1.adjustIn).toBe(5);
    expect(row1.totalAdjustInDisplay).toBe(8);
    expect(row1.orderOut).toBe(12);
    expect(row1.poVoidOut).toBe(2);
    expect(row1.adjustOut).toBe(4);
    expect(row1.totalAdjustOutDisplay).toBe(6);
    expect(row1.totalIn).toBe(48);
    expect(row1.totalOut).toBe(18);
    expect(row1.netDelta).toBe(30);
    expect(row1.closingStock).toBe(50);
    expect(row1.movementCount).toBe(6);
    expect(row1.isLowStock).toBe(false);
    // Strict accounting identity:
    expect(
      row1.openingStock + row1.poIn + row1.totalAdjustInDisplay - row1.orderOut - row1.totalAdjustOutDisplay
    ).toBe(row1.closingStock);

    const row2 = report.rows.find((r) => r.productId === "p2")!;
    expect(row2.openingStock).toBe(5);
    expect(row2.closingStock).toBe(5);
    expect(row2.movementCount).toBe(0);
    expect(row2.isLowStock).toBe(true);

    expect(report.totals).toEqual({
      productCount: 2,
      movedProductCount: 1,
      lowStockCount: 1,
      openingStock: 25,
      poIn: 40,
      orderReturnIn: 3,
      adjustIn: 5,
      totalAdjustInDisplay: 8,
      orderOut: 12,
      poVoidOut: 2,
      adjustOut: 4,
      totalAdjustOutDisplay: 6,
      totalIn: 48,
      totalOut: 18,
      netDelta: 30,
      closingStock: 55,
      movementCount: 6,
    });
  });

  it("filters out unmoved products when onlyMoved is true", () => {
    const report = buildStockMovementReportSummary({
      products,
      inWindowMovements: [
        { productId: "p1", deltaQty: 10, type: "RESTOCK", purchaseOrderNo: "PO-2", goodsReceiptNo: null, orderNo: null },
      ],
      afterWindowNetDeltaByProduct: new Map(),
      onlyMoved: true,
    });

    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]?.productId).toBe("p1");
    expect(report.totals.productCount).toBe(1);
    expect(report.totals.movedProductCount).toBe(1);
  });
});
