import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { updatePurchaseOrderByFactory } from "@/services/factory-portal.service";

describe("factory-portal.service (Multi-Factory isolation & production/pricing updates)", () => {
  it("blocks factory B from modifying a PO belonging to factory A", async () => {
    const mockTx = {
      purchaseOrder: {
        findUnique: vi.fn().mockResolvedValue({
          id: "po-1",
          factoryId: "fac-angthong",
          status: "OPEN",
          items: [],
        }),
      },
    };
    const mockClient = {
      $transaction: vi.fn().mockImplementation(async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
    } as unknown as PrismaClient;

    await expect(
      updatePurchaseOrderByFactory(
        {
          poId: "po-1",
          factoryId: "fac-other",
          actorId: "u-fac-other",
          actorName: "Factory Other",
          input: { factoryStatus: "PRODUCING" },
        },
        mockClient
      )
    ).rejects.toThrow("ไม่มีสิทธิ์แก้ไขใบสั่งซื้อของโรงงานอื่น");
  });

  it("updates factory status, promised date, and recalculates PO cost when factory submits prices", async () => {
    const poUpdates: Array<Record<string, unknown>> = [];
    const mockTx = {
      purchaseOrder: {
        findUnique: vi.fn().mockResolvedValue({
          id: "po-2",
          factoryId: "fac-angthong",
          status: "WAITING_SUPPLIER_PRICE",
          totalCostBaht: 0,
          supplierShippingBaht: 0,
          supplierDiscountBaht: 0,
          supplierPricingLockedAt: null,
          items: [{ id: "item-1", orderedQty: 20, lineTotalBaht: 0 }],
        }),
        update: vi.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => {
          poUpdates.push(args.data);
          return { id: "po-2", ...args.data };
        }),
      },
      purchaseOrderItem: {
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const mockClient = {
      $transaction: vi.fn().mockImplementation(async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
    } as unknown as PrismaClient;

    await updatePurchaseOrderByFactory(
      {
        poId: "po-2",
        factoryId: "fac-angthong",
        actorId: "u-fac-at",
        actorName: "โรงงานอ่างทอง",
        input: {
          factoryStatus: "PRODUCING",
          factoryPromisedDate: "2026-12-28T00:00:00.000Z",
          supplierShippingBaht: 150,
          items: [{ itemId: "item-1", unitCostBaht: 80 }],
        },
      },
      mockClient
    );

    expect(poUpdates[0]).toMatchObject({
      status: "PRICE_SUBMITTED",
      factoryStatus: "PRODUCING",
      totalCostBaht: 1750, // 20 * 80 + 150
      supplierShippingBaht: 150,
    });
  });
});
