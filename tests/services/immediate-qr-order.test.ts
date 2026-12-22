import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { buildPaidShortageEventSuffix, finalizePaidOrderInTx } from "@/services/payment-paid.service";
import { createOrder } from "@/services/order.service";

const { mockState } = vi.hoisted(() => ({
  mockState: {
    createdOrderData: null as Record<string, unknown> | null,
    notifiedCalls: [] as Array<{ orderNo: string; status: string; extra?: unknown }>,
    deductResult: {
      deducted: true,
      shortages: [] as string[],
      shortageItems: [] as Array<{
        productId: string;
        neededQty: number;
        availableQty: number;
        shortageQty: number;
      }>,
    },
    autoPoCreated: null as { id: string; poNo: string } | null,
    autoPoCalls: [] as Array<Record<string, unknown>>,
  },
}));

vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: vi.fn(async () => null) },
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        coupon: { update: vi.fn() },
        user: { findUnique: vi.fn(async () => null), update: vi.fn() },
        order: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            mockState.createdOrderData = data;
            return { id: "ord-1", ...data, items: [], events: [] };
          }),
        },
      })
    ),
  },
}));

vi.mock("@/services/quote.service", () => ({
  quoteCart: vi.fn(async () => ({
    resolvedLines: [
      {
        product: { id: "prod-kp", name: "พอร์คชอป KP", costBaht: 75, stockQty: 0, isActive: true, isBundle: false, bundleComponents: [] },
        quantity: 5,
        unitPriceBaht: 135,
        retailUnitBaht: 135,
        lineTotal: 675,
        appliedTier: "RETAIL",
      },
    ],
    hasBackorder: true,
    backorderProductIds: ["prod-kp"],
    pricingTier: "RETAIL",
    qualifiesWholesale: false,
    totalPacks: 5,
    packsToWholesale: 5,
    retailSubtotalBaht: 675,
    tierSavingsBaht: 0,
    subtotalBaht: 675,
    discountBaht: 0,
    couponApplied: null,
    zone: "BKK",
    shippingBaht: 60,
    codFeeBaht: 0,
    totalBaht: 735,
    amountToFreeShipping: 315,
    settings: { unpaidExpireHours: 24 },
  })),
}));

vi.mock("@/services/order-lifecycle.service", () => ({
  deductOrderStockInTx: vi.fn(async () => mockState.deductResult),
  notifyOrderStatus: vi.fn(async (orderNo: string, status: string, extra?: unknown) => {
    mockState.notifiedCalls.push({ orderNo, status, extra });
  }),
}));

vi.mock("@/services/purchase-order-auto.service", () => ({
  ensurePostPaymentAutoPoInTx: vi.fn(async (_tx: unknown, params: Record<string, unknown>) => {
    mockState.autoPoCalls.push(params);
    return mockState.autoPoCreated;
  }),
}));

describe("immediate QR checkout & post-payment OPEN Auto-PO orchestration", () => {
  beforeEach(() => {
    mockState.createdOrderData = null;
    mockState.notifiedCalls = [];
    mockState.autoPoCalls = [];
    mockState.autoPoCreated = null;
    mockState.deductResult = { deducted: true, shortages: [], shortageItems: [] };
  });

  it("creates order directly as PENDING_PAYMENT using latest DB prices even when stock is 0 (no upfront Auto-PO)", async () => {
    const order = await createOrder({
      items: [{ productId: "prod-kp", quantity: 5 }],
      customerName: "สมชาย จ่ายเลย",
      customerPhone: "0812345678",
      customerEmail: "",
      deliveryMethod: "COLD_CHAIN",
      postalCode: "10110",
      addressText: "123 สุขุมวิท กทม.",
      paymentMethod: "PROMPTPAY",
      couponCode: "",
      note: "",
      channel: "WEB",
    });

    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.totalBaht).toBe(735);
    expect(order.expiresAt).toBeInstanceOf(Date);
    expect(order.autoPurchaseOrder).toBeNull();
    expect(mockState.autoPoCalls).toHaveLength(0);
    expect(mockState.notifiedCalls).toEqual([
      { orderNo: order.orderNo, status: "PENDING_PAYMENT", extra: undefined },
    ]);
  });

  it("creates OPEN Auto-PO inside PAID transaction only when shortages remain and formats audit note", async () => {
    mockState.deductResult = {
      deducted: true,
      shortages: ["SB-KP (พอร์คชอป KP) ค้างตัด 5 แต่มี 2"],
      shortageItems: [{ productId: "prod-kp", neededQty: 5, availableQty: 2, shortageQty: 3 }],
    };
    mockState.autoPoCreated = { id: "po-open-1", poNo: "PO-202612-0001" };

    const res = await finalizePaidOrderInTx({} as Prisma.TransactionClient, {
      orderId: "ord-1",
      orderNo: "SB261222-TEST",
      customerName: "สมชาย จ่ายเลย",
      customerPhone: "0812345678",
      actorId: "admin-1",
    });

    expect(res.autoPo).toEqual({ id: "po-open-1", poNo: "PO-202612-0001" });
    expect(mockState.autoPoCalls).toHaveLength(1);
    expect(mockState.autoPoCalls[0]?.shortages).toEqual([
      { productId: "prod-kp", neededQty: 5, availableQty: 2, shortageQty: 3 },
    ]);

    const suffix = buildPaidShortageEventSuffix(res);
    expect(suffix).toContain("PO-202612-0001");
    expect(suffix).toContain("OPEN");
    expect(suffix).toContain("สต็อกไม่พอ");
  });

  it("does not trigger Auto-PO when stock is sufficient on PAID", async () => {
    mockState.deductResult = { deducted: true, shortages: [], shortageItems: [] };

    const res = await finalizePaidOrderInTx({} as Prisma.TransactionClient, {
      orderId: "ord-2",
      orderNo: "SB261222-FULL",
      customerName: "สมหญิง ครบสต็อก",
      customerPhone: "0899998888",
      actorId: null,
    });

    expect(res.autoPo).toBeNull();
    expect(mockState.autoPoCalls).toHaveLength(0);
    expect(buildPaidShortageEventSuffix(res)).toBe("");
  });
});
