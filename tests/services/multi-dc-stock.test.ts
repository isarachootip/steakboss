import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { applyDcStockDeltaInTx } from "@/services/dc.service";

describe("dc.service (Multi-DC isolated stock & product aggregate sync)", () => {
  it("updates DcProductStock for target DC, syncs aggregate Product.stockQty, and writes dcId on StockMovement", async () => {
    const stockState = new Map<string, number>([
      ["dc-hq:prod-1", 50],
      ["dc-north:prod-1", 10],
    ]);
    const movements: Array<Record<string, unknown>> = [];
    let syncedProductQty = 60;

    const mockTx = {
      dcProductStock: {
        findUnique: vi.fn().mockImplementation(async (args: { where: { dcId_productId: { dcId: string; productId: string } } }) => {
          const key = `${args.where.dcId_productId.dcId}:${args.where.dcId_productId.productId}`;
          const qty = stockState.get(key);
          return qty === undefined ? null : { id: key, stockQty: qty };
        }),
        update: vi.fn().mockImplementation(async (args: { where: { id: string }; data: { stockQty: number } }) => {
          stockState.set(args.where.id, args.data.stockQty);
          return args;
        }),
        create: vi.fn().mockImplementation(async (args: { data: { dcId: string; productId: string; stockQty: number } }) => {
          stockState.set(`${args.data.dcId}:${args.data.productId}`, args.data.stockQty);
          return args;
        }),
        aggregate: vi.fn().mockImplementation(async () => {
          let sum = 0;
          for (const v of stockState.values()) sum += v;
          return { _sum: { stockQty: sum } };
        }),
      },
      product: {
        update: vi.fn().mockImplementation(async (args: { data: { stockQty: number } }) => {
          syncedProductQty = args.data.stockQty;
          return args;
        }),
      },
      stockMovement: {
        create: vi.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => {
          movements.push(args.data);
          return args;
        }),
      },
    } as unknown as Prisma.TransactionClient;

    const res = await applyDcStockDeltaInTx(mockTx, {
      dcId: "dc-north",
      productId: "prod-1",
      deltaQty: 25,
      type: "RESTOCK",
      reason: "รับเข้า DC เหนือ",
      actorId: "admin-north",
    });

    expect(res.stockQty).toBe(35);
    expect(stockState.get("dc-hq:prod-1")).toBe(50); // untouched!
    expect(stockState.get("dc-north:prod-1")).toBe(35);
    expect(syncedProductQty).toBe(85);
    expect(movements[0]).toMatchObject({
      dcId: "dc-north",
      productId: "prod-1",
      deltaQty: 25,
      type: "RESTOCK",
    });
  });
});
