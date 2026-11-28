import { describe, expect, it } from "vitest";
import {
  buildStockMovementLedger,
  classifyStockMovement,
  normalizeAdjustmentInput,
} from "@/domain/stock-movement";

describe("stock-movement domain", () => {
  it("normalizes ADJUST_IN, ADJUST_OUT, and SET_COUNT modes cleanly", () => {
    expect(
      normalizeAdjustmentInput({ mode: "ADJUST_IN", qty: 12, currentStock: 20 })
    ).toEqual({ deltaQty: 12, type: "ADJUST_IN", nextStock: 32 });

    expect(
      normalizeAdjustmentInput({ mode: "ADJUST_OUT", qty: 5, currentStock: 20 })
    ).toEqual({ deltaQty: -5, type: "ADJUST_OUT", nextStock: 15 });

    expect(
      normalizeAdjustmentInput({ mode: "SET_COUNT", qty: 28, currentStock: 20 })
    ).toEqual({ deltaQty: 8, type: "ADJUST_IN", nextStock: 28 });

    expect(
      normalizeAdjustmentInput({ mode: "SET_COUNT", qty: 14, currentStock: 20 })
    ).toEqual({ deltaQty: -6, type: "ADJUST_OUT", nextStock: 14 });

    expect(() =>
      normalizeAdjustmentInput({ mode: "SET_COUNT", qty: 20, currentStock: 20 })
    ).toThrow();

    expect(() =>
      normalizeAdjustmentInput({ mode: "ADJUST_OUT", qty: 25, currentStock: 20 })
    ).toThrow();
  });

  it("classifies PO IN, Order OUT, Release IN, Adjust-IN, and Adjust-OUT accurately", () => {
    const poIn = classifyStockMovement({
      type: "RESTOCK",
      deltaQty: 50,
      purchaseOrderNo: "PO-202611-0001",
      goodsReceiptNo: "GRN-202611-0001",
      orderNo: null,
    });
    expect(poIn.direction).toBe("IN");
    expect(poIn.sourceCategory).toBe("PO");

    const orderOut = classifyStockMovement({
      type: "DEDUCT",
      deltaQty: -4,
      purchaseOrderNo: null,
      goodsReceiptNo: null,
      orderNo: "SB261128-ABCD",
    });
    expect(orderOut.direction).toBe("OUT");
    expect(orderOut.sourceCategory).toBe("ORDER");

    const adjIn = classifyStockMovement({
      type: "ADJUST_IN",
      deltaQty: 6,
      purchaseOrderNo: null,
      goodsReceiptNo: null,
      orderNo: null,
    });
    expect(adjIn.direction).toBe("IN");
    expect(adjIn.sourceCategory).toBe("ADJUST_IN");

    const adjOut = classifyStockMovement({
      type: "ADJUST_OUT",
      deltaQty: -2,
      purchaseOrderNo: null,
      goodsReceiptNo: null,
      orderNo: null,
    });
    expect(adjOut.direction).toBe("OUT");
    expect(adjOut.sourceCategory).toBe("ADJUST_OUT");
  });

  it("computes accurate running balances and IN/OUT summary from newest to oldest", () => {
    // Sequence chronologically: start 10 -> PO +50 (60) -> Order -8 (52) -> Adjust-OUT -2 (50) -> Adjust-IN +5 (55)
    const rowsDesc = [
      {
        id: "m4",
        deltaQty: 5,
        type: "ADJUST_IN",
        reason: "ตรวจนับเกิน",
        orderNo: null,
        purchaseOrderNo: null,
        goodsReceiptNo: null,
        actorName: "Owner",
        poId: null,
        createdAt: new Date("2026-11-28T12:00:00Z"),
      },
      {
        id: "m3",
        deltaQty: -2,
        type: "ADJUST_OUT",
        reason: "ของเสีย",
        orderNo: null,
        purchaseOrderNo: null,
        goodsReceiptNo: null,
        actorName: "Owner",
        poId: null,
        createdAt: new Date("2026-11-28T11:00:00Z"),
      },
      {
        id: "m2",
        deltaQty: -8,
        type: "DEDUCT",
        reason: "ตัดสต็อกยืนยันชำระเงิน",
        orderNo: "SB261128-1111",
        purchaseOrderNo: null,
        goodsReceiptNo: null,
        actorName: null,
        poId: null,
        createdAt: new Date("2026-11-28T10:00:00Z"),
      },
      {
        id: "m1",
        deltaQty: 50,
        type: "RESTOCK",
        reason: "รับสินค้าตาม PO",
        orderNo: null,
        purchaseOrderNo: "PO-202611-0001",
        goodsReceiptNo: "GRN-202611-0001",
        actorName: "Owner",
        poId: "po-id-1",
        createdAt: new Date("2026-11-28T09:00:00Z"),
      },
    ];

    const ledger = buildStockMovementLedger(55, rowsDesc);
    expect(ledger.rows.map((r) => r.balanceAfter)).toEqual([55, 50, 52, 60]);
    expect(ledger.summary).toEqual({
      currentStock: 55,
      totalIn: 55,
      totalOut: 10,
      poIn: 50,
      adjustIn: 5,
      orderOut: 8,
      adjustOut: 2,
    });
  });
});
