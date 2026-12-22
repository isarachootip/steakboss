import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockTx, mockSaveUpload, mockParseGemini } = vi.hoisted(() => ({
  mockTx: {
    product: { findMany: vi.fn() },
    purchaseOrder: { findFirst: vi.fn(), create: vi.fn() },
  },
  mockSaveUpload: vi.fn(),
  mockParseGemini: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    ...mockTx,
    $transaction: async <T>(fn: (tx: typeof mockTx) => Promise<T>): Promise<T> =>
      fn(mockTx),
  },
}));

vi.mock("@/services/upload.service", () => ({
  saveUploadedImage: mockSaveUpload,
}));

vi.mock("@/services/adapters/gemini-receipt.adapter", () => ({
  parseSupplierSlipWithGemini: mockParseGemini,
}));

import {
  createQuickPoFromSlip,
  parseSlipForNewQuickPo,
} from "@/services/quick-po-from-slip.service";

describe("quick-po-from-slip.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("parses order slip against catalog products and returns member customer info", async () => {
    mockSaveUpload.mockResolvedValue({ url: "/api/uploads/order-t02004.webp" });
    mockTx.product.findMany.mockResolvedValue([
      { id: "p-1", sku: "SB-MINI-CHK", name: "มินิสเต๊กไก่" },
    ]);
    mockParseGemini.mockResolvedValue({
      status: "OK",
      message: "อ่านเอกสารบิลสำเร็จ (3 รายการ)",
      data: {
        receiptNo: "T02004",
        printedAt: "21-12-2569 13:40",
        customerName: "คุณแหม่ม",
        customerPhone: "09xxxx6292",
        subtotalBaht: 170,
        discountLabel: "ลด10%",
        discountBaht: 17,
        grandTotalBaht: 153,
        totalQty: 61,
        items: [
          { name: "มินิสเต๊กไก่(ราคาขายส่ง)", qty: 10, unitPriceBaht: 9, lineTotalBaht: 90 },
          { name: "ลังโฟม+ค่าส่งถึงบ้าน(ราคา)", qty: 1, unitPriceBaht: 80, lineTotalBaht: 80 },
          { name: "น้ำซอสข้าวผัดสเต็ก30g", qty: 50, unitPriceBaht: 0, lineTotalBaht: 0 },
        ],
      },
    });

    const result = await parseSlipForNewQuickPo("data:image/jpeg;base64,AAAA");
    expect(result.supplierSlipUrl).toBe("/api/uploads/order-t02004.webp");
    expect(result.parsed?.customerName).toBe("คุณแหม่ม");
    expect(result.matchResult?.detectedShippingBaht).toBe(80);
    expect(result.matchResult?.freebieCount).toBe(1);
    expect(result.matchResult?.lines[0]?.matchedProductId).toBe("p-1");
  });

  it("creates Quick PO in PRICE_SUBMITTED with freebies, shipping expense, and discount", async () => {
    mockTx.product.findMany.mockResolvedValue([
      { id: "p-1", sku: "SB-MINI-CHK", name: "มินิสเต๊กไก่" },
    ]);
    mockTx.purchaseOrder.findFirst.mockResolvedValue(null);
    mockTx.purchaseOrder.create.mockImplementation(async ({ data }) => ({
      id: "po-new-1",
      ...data,
      supplierPricingLockedAt: null,
      customerSubtotalBaht: 0,
      customerShippingBaht: 0,
      customerDiscountBaht: 0,
      vatAmountBaht: 0,
      customerTotalBaht: 0,
      customerPaymentToken: null,
      customerSlipUrl: null,
      customerSlipHash: null,
      customerSlipTransRef: null,
      customerSlipProvider: null,
      customerSlipRejectReason: null,
      customerPaidByUserId: null,
      customerPaidByName: null,
      customerPaidAt: null,
      sourceOrderId: null,
      sourceOrder: null,
      approvedById: null,
      approvedAt: null,
      closedAt: null,
      createdAt: new Date("2026-12-22T00:00:00.000Z"),
      updatedAt: new Date("2026-12-22T00:00:00.000Z"),
      receipts: [],
      items: data.items.create.map((it: Record<string, unknown>, i: number) => ({
        id: `item-${i + 1}`,
        purchaseOrderId: "po-new-1",
        product: null,
        ...it,
      })),
    }));

    const created = await createQuickPoFromSlip(
      {
        supplierName: "บริษัท SteakBoss",
        expectedDate: new Date("2026-12-25T00:00:00.000Z"),
        customerName: "คุณแหม่ม",
        customerPhone: "09xxxx6292",
        customerType: "INDIVIDUAL",
        taxCompanyName: "",
        taxId: "",
        taxAddress: "",
        note: "นำเข้าจากบิล T02004",
        supplierSlipUrl: "/api/uploads/order-t02004.webp",
        supplierReceiptNo: "T02004",
        supplierShippingBaht: 80,
        supplierDiscountBaht: 389,
        items: [
          {
            productId: "p-1",
            customName: "",
            unitLabel: "ชิ้น",
            itemNote: "",
            orderedQty: 10,
            unitCostBaht: 9,
          },
          {
            productId: null,
            customName: "น้ำซอสข้าวผัดสเต็ก30g",
            unitLabel: "ชิ้น",
            itemNote: "ของแถมจากใบ Order",
            orderedQty: 50,
            unitCostBaht: 0,
          },
        ],
      },
      { userId: "admin-1", name: "Admin A (นำเข้าใบ Order)" }
    );

    expect(created.poMode).toBe("QUICK_QUOTE");
    expect(created.status).toBe("PRICE_SUBMITTED");
    expect(created.supplierShippingBaht).toBe(80);
    expect(created.supplierDiscountBaht).toBe(389);
    expect(created.supplierReceiptNo).toBe("T02004");
    expect(created.items).toHaveLength(2);
    expect(created.items[1]?.productNameSnapshot).toBe("น้ำซอสข้าวผัดสเต็ก30g");
    expect(created.items[1]?.unitCostBaht).toBe(0);
    expect(created.items[1]?.sellUnitPriceBaht).toBe(0);
  });
});
