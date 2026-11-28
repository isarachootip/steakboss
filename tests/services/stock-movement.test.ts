import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { adjustProductStock } from "@/services/product.service";
import { getProductStockMovements } from "@/services/stock-movement.service";
import { adjustStockSchema } from "@/schemas/product.schema";

describe("stock-movement service & Adjust-IN / Adjust-OUT", () => {
  it("validates ADJUST_IN (+) and ADJUST_OUT (-) payloads strictly at schema boundary", () => {
    expect(
      adjustStockSchema.safeParse({
        deltaQty: 5,
        type: "ADJUST_IN",
        reason: "ตรวจนับเกิน",
      }).success
    ).toBe(true);

    expect(
      adjustStockSchema.safeParse({
        deltaQty: -3,
        type: "ADJUST_OUT",
        reason: "ชำรุด",
      }).success
    ).toBe(true);

    // Mismatched signs must be rejected
    expect(
      adjustStockSchema.safeParse({
        deltaQty: -5,
        type: "ADJUST_IN",
        reason: "wrong sign",
      }).success
    ).toBe(false);

    expect(
      adjustStockSchema.safeParse({
        deltaQty: 5,
        type: "ADJUST_OUT",
        reason: "wrong sign",
      }).success
    ).toBe(false);

    expect(
      adjustStockSchema.safeParse({
        deltaQty: 0,
        type: "ADJUST_IN",
        reason: "zero",
      }).success
    ).toBe(false);
  });

  it("records ADJUST_IN and ADJUST_OUT movements and returns per-SKU IN/OUT ledger with running balance", async () => {
    const kp = await db.product.findUniqueOrThrow({ where: { slug: "pork-chop-kp" } });
    const before = kp.stockQty;
    const actorTag = `test-sm-${Date.now()}`;

    try {
      await adjustProductStock({
        productId: kp.id,
        deltaQty: 7,
        type: "ADJUST_IN",
        reason: "ตรวจนับเกินสต็อก",
        actorId: actorTag,
      });
      await adjustProductStock({
        productId: kp.id,
        deltaQty: -2,
        type: "ADJUST_OUT",
        reason: "ตัดซองชำรุด",
        actorId: actorTag,
      });

      const current = await db.product.findUniqueOrThrow({ where: { id: kp.id } });
      expect(current.stockQty).toBe(before + 5);

      const allLedger = await getProductStockMovements({ productId: kp.id });
      expect(allLedger.product.sku).toBe(kp.sku);
      expect(allLedger.product.stockQty).toBe(before + 5);
      expect(allLedger.movements[0]?.type).toBe("ADJUST_OUT");
      expect(allLedger.movements[0]?.outQty).toBe(2);
      expect(allLedger.movements[0]?.balanceAfter).toBe(before + 5);
      expect(allLedger.movements[1]?.type).toBe("ADJUST_IN");
      expect(allLedger.movements[1]?.inQty).toBe(7);
      expect(allLedger.movements[1]?.balanceAfter).toBe(before + 7);

      const inOnly = await getProductStockMovements({
        productId: kp.id,
        direction: "IN",
      });
      expect(inOnly.movements.every((m) => m.direction === "IN")).toBe(true);

      const outOnly = await getProductStockMovements({
        productId: kp.id,
        direction: "OUT",
      });
      expect(outOnly.movements.every((m) => m.direction === "OUT")).toBe(true);
    } finally {
      await db.product.update({ where: { id: kp.id }, data: { stockQty: before } });
      await db.stockMovement.deleteMany({
        where: { productId: kp.id, actorId: actorTag },
      });
    }
  });
});
