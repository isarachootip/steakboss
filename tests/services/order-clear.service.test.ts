import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

const { mockBackfill } = vi.hoisted(() => ({
  mockBackfill: vi.fn(),
}));

vi.mock("@/services/customer-backfill.service", () => ({
  backfillGuestCustomersInTx: mockBackfill,
}));

import { clearAllOrders, getClearOrdersSummary } from "@/services/order-clear.service";

describe("order-clear.service", () => {
  const mockTx = {
    purchaseOrder: { updateMany: vi.fn() },
    payment: { deleteMany: vi.fn() },
    orderEvent: { deleteMany: vi.fn() },
    orderItem: { deleteMany: vi.fn() },
    order: { deleteMany: vi.fn() },
    coupon: { updateMany: vi.fn() },
    user: { count: vi.fn() },
  };

  const mockClient = {
    order: { count: vi.fn() },
    payment: { count: vi.fn() },
    orderItem: { count: vi.fn() },
    orderEvent: { count: vi.fn() },
    purchaseOrder: { count: vi.fn() },
    user: { count: vi.fn() },
    $transaction: vi.fn((fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("summarizes orders and preserved records before clearing", async () => {
    mockClient.order.count.mockResolvedValue(12);
    mockClient.payment.count.mockResolvedValue(9);
    mockClient.orderItem.count.mockResolvedValue(28);
    mockClient.orderEvent.count.mockResolvedValue(30);
    mockClient.purchaseOrder.count.mockResolvedValueOnce(2).mockResolvedValueOnce(5);
    mockClient.user.count.mockResolvedValue(15);

    const summary = await getClearOrdersSummary(mockClient as unknown as PrismaClient);
    expect(summary).toEqual({
      orders: 12,
      payments: 9,
      orderItems: 28,
      orderEvents: 30,
      linkedPurchaseOrders: 2,
      preservedPurchaseOrders: 5,
      preservedCustomers: 15,
    });
  });

  it("clears only order tables, detaches POs, backfills guests, and preserves POs/stock/chats", async () => {
    mockBackfill.mockResolvedValue(3);
    mockTx.purchaseOrder.updateMany.mockResolvedValue({ count: 2 });
    mockTx.payment.deleteMany.mockResolvedValue({ count: 9 });
    mockTx.orderEvent.deleteMany.mockResolvedValue({ count: 30 });
    mockTx.orderItem.deleteMany.mockResolvedValue({ count: 28 });
    mockTx.order.deleteMany.mockResolvedValue({ count: 12 });
    mockTx.coupon.updateMany.mockResolvedValue({ count: 1 });
    mockTx.user.count.mockResolvedValue(18);

    const result = await clearAllOrders(mockClient as unknown as PrismaClient);

    expect(mockBackfill).toHaveBeenCalledTimes(1);
    expect(mockTx.purchaseOrder.updateMany).toHaveBeenCalledWith({
      where: { sourceOrderId: { not: null } },
      data: { sourceOrderId: null },
    });
    expect(result).toEqual({
      backfilledCustomers: 3,
      detachedPurchaseOrders: 2,
      deletedOrders: 12,
      deletedPayments: 9,
      deletedOrderItems: 28,
      deletedOrderEvents: 30,
      resetCoupons: 1,
      preservedCustomers: 18,
    });
  });
});
