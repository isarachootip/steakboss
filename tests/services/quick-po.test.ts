import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockTx, mockVerifySlip, mockGetSettings } = vi.hoisted(() => ({
  mockTx: {
    product: { findMany: vi.fn(), update: vi.fn() },
    purchaseOrder: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    purchaseOrderItem: { update: vi.fn() },
    goodsReceipt: { findFirst: vi.fn(), create: vi.fn() },
    stockMovement: { create: vi.fn() },
    payment: { findUnique: vi.fn() },
  },
  mockVerifySlip: vi.fn(),
  mockGetSettings: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    ...mockTx,
    $transaction: async <T>(fn: (tx: typeof mockTx) => Promise<T>): Promise<T> =>
      fn(mockTx),
  },
}));

vi.mock("@/services/adapters/slip.adapter", () => ({
  computeSlipHash: (raw: string) => `hash-${raw.slice(0, 12)}`,
  verifySlipWithAdapter: mockVerifySlip,
}));

vi.mock("@/services/settings.service", () => ({
  getStoreSettings: mockGetSettings,
}));

import {
  approveQuickPoPricing,
  createQuickPurchaseOrder,
  reviewQuickPoCustomerSlip,
} from "@/services/quick-po.service";
import { submitSupplierPricingByToken } from "@/services/quick-po-supplier-portal.service";
import {
  getCustomerPaymentPortalData,
  submitCustomerPoSlipByToken,
} from "@/services/quick-po-customer-portal.service";
import { receivePurchaseOrder } from "@/services/goods-receipt.service";

function makeBasePoRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "po-1",
    poNo: "PO-202612-0001",
    poMode: "QUICK_QUOTE",
    supplierName: "บริษัท SteakBoss",
    status: "WAITING_SUPPLIER_PRICE",
    expectedDate: new Date("2026-12-15T00:00:00.000Z"),
    note: "",
    totalCostBaht: 0,
    supplierShippingBaht: 0,
    supplierPricingToken: "sup-token-1",
    supplierPricingLockedAt: null,
    supplierSubmittedByUserId: null,
    supplierSubmittedByName: null,
    supplierSubmittedAt: null,
    customerName: "บจก. ลูกค้า",
    customerPhone: "0891112222",
    customerType: "CORPORATE",
    taxCompanyName: "บจก. ลูกค้า จำกัด",
    taxId: "0105559999999",
    taxAddress: "กทม.",
    vatRate: 0.07,
    customerSubtotalBaht: 0,
    customerShippingBaht: 0,
    customerDiscountBaht: 0,
    vatAmountBaht: 0,
    customerTotalBaht: 0,
    customerPaymentToken: null,
    customerPaymentStatus: "NONE",
    customerSlipUrl: null,
    customerSlipHash: null,
    customerSlipTransRef: null,
    customerSlipProvider: null,
    customerSlipRejectReason: null,
    customerPaidByUserId: null,
    customerPaidByName: null,
    customerPaidAt: null,
    createdById: "admin-1",
    sourceOrderId: null,
    sourceOrder: null,
    approvedById: null,
    approvedAt: null,
    closedAt: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    receipts: [],
    items: [
      {
        id: "item-1",
        purchaseOrderId: "po-1",
        productId: "prod-1",
        skuSnapshot: "SKU-KP",
        productNameSnapshot: "พอร์คชอป",
        unitLabel: "แพ็ค",
        itemNote: "",
        orderedQty: 10,
        receivedQty: 0,
        unitCostBaht: 0,
        lineTotalBaht: 0,
        sellUnitPriceBaht: 0,
        sellLineTotalBaht: 0,
        product: { id: "prod-1", sku: "SKU-KP", name: "พอร์คชอป", stockQty: 20, weightGrams: 500, packSize: 1 },
      },
      {
        id: "item-2",
        purchaseOrderId: "po-1",
        productId: null,
        skuSnapshot: "CUSTOM",
        productNameSnapshot: "เนื้อตัดพิเศษ",
        unitLabel: "กก.",
        itemNote: "หั่นหนา 2 ซม.",
        orderedQty: 2,
        receivedQty: 0,
        unitCostBaht: 0,
        lineTotalBaht: 0,
        sellUnitPriceBaht: 0,
        sellLineTotalBaht: 0,
        product: null,
      },
    ],
    ...overrides,
  };
}

describe("quick-po & portal services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSettings.mockResolvedValue({
      promptpayId: "0932896292",
      promptpayName: "วรัป เจริญโพธิ์",
    });
  });

  it("creates Quick PO with catalog + free-text items and generates supplier token", async () => {
    mockTx.product.findMany.mockResolvedValue([
      { id: "prod-1", sku: "SKU-KP", name: "พอร์คชอป", isBundle: false },
    ]);
    mockTx.purchaseOrder.findFirst.mockResolvedValue(null);
    mockTx.purchaseOrder.create.mockImplementation(async ({ data }) =>
      makeBasePoRow({
        supplierPricingToken: data.supplierPricingToken,
        totalCostBaht: data.totalCostBaht,
        items: data.items.create.map(
          (
            it: {
              productId: string | null;
              skuSnapshot: string;
              productNameSnapshot: string;
              unitLabel: string;
              itemNote: string;
              orderedQty: number;
              unitCostBaht: number;
              lineTotalBaht: number;
            },
            idx: number
          ) => ({
            ...makeBasePoRow().items[idx]!,
            ...it,
          })
        ),
      })
    );

    const created = await createQuickPurchaseOrder(
      {
        supplierName: "บริษัท SteakBoss",
        expectedDate: new Date("2026-12-15T00:00:00.000Z"),
        customerName: "บจก. ลูกค้า",
        customerPhone: "0891112222",
        customerType: "CORPORATE",
        taxCompanyName: "บจก. ลูกค้า จำกัด",
        taxId: "0105559999999",
        taxAddress: "กทม.",
        note: "",
        items: [
          {
            productId: "prod-1",
            customName: "",
            unitLabel: "แพ็ค",
            itemNote: "",
            orderedQty: 10,
            unitCostBaht: 52,
          },
          {
            productId: null,
            customName: "เนื้อตัดพิเศษ",
            unitLabel: "กก.",
            itemNote: "หั่นหนา",
            orderedQty: 2,
            unitCostBaht: 0,
          },
        ],
      },
      "admin-1"
    );

    expect(created.status).toBe("WAITING_SUPPLIER_PRICE");
    expect(created.supplierPricingToken).toBeTruthy();
    expect(created.totalCostBaht).toBe(520);
    expect(created.items[0]?.unitCostBaht).toBe(52);
    expect(created.items[0]?.lineTotalBaht).toBe(520);
    expect(created.items[1]?.productId).toBeNull();
    expect(created.items[1]?.skuSnapshot).toBe("CUSTOM");
    expect(created.items[1]?.unitCostBaht).toBe(0);
  });

  it("blocks supplier pricing submission after Admin approves and locks", async () => {
    mockTx.purchaseOrder.findUnique.mockResolvedValue(
      makeBasePoRow({
        status: "WAITING_CUSTOMER_PAYMENT",
        supplierPricingLockedAt: new Date("2026-12-01T10:00:00.000Z"),
      })
    );

    await expect(
      submitSupplierPricingByToken(
        "sup-token-1",
        { items: [{ itemId: "item-1", unitCostBaht: 120 }], supplierShippingBaht: 0 },
        { userId: "line-sup", name: "SteakBoss Sales" }
      )
    ).rejects.toThrow(/ล็อกราคาแล้ว/);
  });

  it("approves pricing with VAT 7%, locks supplier link, and hides cost from customer portal", async () => {
    const pricedRow = makeBasePoRow({
      status: "PRICE_SUBMITTED",
      items: makeBasePoRow().items.map((it, idx) => ({
        ...it,
        unitCostBaht: idx === 0 ? 100 : 250,
        lineTotalBaht: idx === 0 ? 1000 : 500,
      })),
    });
    mockTx.purchaseOrder.findUnique.mockResolvedValue(pricedRow);
    mockTx.purchaseOrderItem.update.mockResolvedValue({});
    mockTx.purchaseOrder.update.mockImplementation(async ({ data }) =>
      makeBasePoRow({
        ...data,
        items: pricedRow.items.map((it, idx) => ({
          ...it,
          sellUnitPriceBaht: idx === 0 ? 120 : 300,
          sellLineTotalBaht: idx === 0 ? 1200 : 600,
        })),
      })
    );

    const approved = await approveQuickPoPricing(
      "po-1",
      {
        items: [
          { itemId: "item-1", sellUnitPriceBaht: 120 },
          { itemId: "item-2", sellUnitPriceBaht: 300 },
        ],
        customerShippingBaht: 0,
        customerDiscountBaht: 0,
        customerType: "CORPORATE",
        taxCompanyName: "บจก. ลูกค้า จำกัด",
        taxId: "0105559999999",
        taxAddress: "กทม.",
      },
      "admin-1"
    );

    expect(approved.status).toBe("WAITING_CUSTOMER_PAYMENT");
    expect(approved.supplierPricingLockedAt).toBeTruthy();
    expect(approved.customerSubtotalBaht).toBe(1800);
    expect(approved.vatAmountBaht).toBe(126);
    expect(approved.customerTotalBaht).toBe(1926);

    mockTx.purchaseOrder.findUnique.mockResolvedValue(
      makeBasePoRow({
        status: "WAITING_CUSTOMER_PAYMENT",
        customerPaymentToken: "pay-token-1",
        customerPaymentStatus: "PENDING",
        customerSubtotalBaht: 1800,
        vatAmountBaht: 126,
        customerTotalBaht: 1926,
      })
    );
    const customerPortal = await getCustomerPaymentPortalData("pay-token-1");
    expect(customerPortal?.qrDataUrl).toContain("data:image/png;base64");
    expect(JSON.stringify(customerPortal)).not.toContain("unitCostBaht");
    expect(JSON.stringify(customerPortal)).not.toContain("totalCostBaht");
  });

  it("transitions PO to OPEN on verified slip and supports admin manual slip review", async () => {
    const payRow = makeBasePoRow({
      status: "WAITING_CUSTOMER_PAYMENT",
      customerPaymentToken: "pay-token-1",
      customerPaymentStatus: "PENDING",
      customerTotalBaht: 1926,
    });
    mockTx.purchaseOrder.findUnique.mockResolvedValue(payRow);
    mockTx.payment.findUnique.mockResolvedValue(null);
    mockVerifySlip.mockResolvedValue({
      status: "VERIFIED",
      provider: "sandbox",
      slipHash: "hash-valid",
      transRef: "REF-123",
    });
    mockTx.purchaseOrder.update.mockResolvedValue({ ...payRow, status: "OPEN", customerPaymentStatus: "VERIFIED" });

    const res = await submitCustomerPoSlipByToken(
      "pay-token-1",
      { slipBase64: "data:image/png;base64,VALID_SLIP_DATA_12345" },
      { userId: "line-cust", name: "ลูกค้า LINE" }
    );
    expect(res.paymentStatus).toBe("VERIFIED");
    expect(res.poStatus).toBe("OPEN");

    mockTx.purchaseOrder.findUnique.mockResolvedValue({
      ...payRow,
      customerPaymentStatus: "SLIP_SUBMITTED",
      customerSlipUrl: "data:image/png;base64,SLIP",
    });
    mockTx.purchaseOrder.update.mockResolvedValue(
      makeBasePoRow({ status: "OPEN", customerPaymentStatus: "VERIFIED" })
    );
    const reviewed = await reviewQuickPoCustomerSlip("po-1", { decision: "APPROVE" }, "admin-1");
    expect(reviewed.status).toBe("OPEN");
  });

  it("skips stock update and StockMovement for free-text items during GoodsReceipt", async () => {
    const openPo = makeBasePoRow({ status: "OPEN" });
    mockTx.purchaseOrder.findUnique.mockResolvedValue(openPo);
    mockTx.goodsReceipt.findFirst.mockResolvedValue(null);
    mockTx.goodsReceipt.create.mockResolvedValue({});
    mockTx.purchaseOrderItem.update.mockResolvedValue({});
    mockTx.product.update.mockResolvedValue({});
    mockTx.stockMovement.create.mockResolvedValue({});
    mockTx.purchaseOrder.update.mockResolvedValue(makeBasePoRow({ status: "RECEIVED" }));

    await receivePurchaseOrder({
      purchaseOrderId: "po-1",
      input: {
        deliveryNoteNo: "DO-1",
        note: "",
        items: [
          { purchaseOrderItemId: "item-1", receivedQty: 10 },
          { purchaseOrderItemId: "item-2", receivedQty: 2 },
        ],
      },
      actorId: "admin-1",
      includeCost: true,
    });

    expect(mockTx.purchaseOrderItem.update).toHaveBeenCalledTimes(2);
    expect(mockTx.product.update).toHaveBeenCalledTimes(1);
    expect(mockTx.stockMovement.create).toHaveBeenCalledTimes(1);
  });

  it("converts แพ็ค to pieces using packSize when receiving stock into inventory", async () => {
    const base = makeBasePoRow({ status: "OPEN" });
    base.items[0]!.unitLabel = "แพ็ค";
    base.items[0]!.product = {
      ...base.items[0]!.product!,
      packSize: 5,
    };
    mockTx.purchaseOrder.findUnique.mockResolvedValue(base);
    mockTx.goodsReceipt.findFirst.mockResolvedValue(null);
    mockTx.goodsReceipt.create.mockResolvedValue({});
    mockTx.purchaseOrderItem.update.mockResolvedValue({});
    mockTx.product.update.mockResolvedValue({});
    mockTx.stockMovement.create.mockResolvedValue({});
    mockTx.purchaseOrder.update.mockResolvedValue(makeBasePoRow({ status: "PARTIAL" }));

    await receivePurchaseOrder({
      purchaseOrderId: "po-1",
      input: {
        deliveryNoteNo: "DO-2",
        note: "",
        items: [{ purchaseOrderItemId: "item-1", receivedQty: 2 }],
      },
      actorId: "admin-1",
      includeCost: true,
    });

    expect(mockTx.product.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "prod-1" },
        data: expect.objectContaining({ stockQty: { increment: 10 } }),
      })
    );
    expect(mockTx.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ deltaQty: 10 }),
      })
    );
  });
});
