import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockTx, mockSaveUpload, mockParseGemini } = vi.hoisted(() => ({
  mockTx: {
    purchaseOrder: { findUnique: vi.fn(), update: vi.fn() },
    purchaseOrderItem: { update: vi.fn(), create: vi.fn() },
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

import { calculateQuickPoCustomerTotals } from "@/domain/quick-po";
import {
  importSupplierSlipPricingForPo,
  parseSupplierSlipForPo,
} from "@/services/supplier-slip-import.service";

function makeQuickPoRow(overrides: Record<string, unknown> = {}) {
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
    supplierDiscountBaht: 0,
    supplierSlipUrl: null,
    supplierReceiptNo: "",
    supplierPricingToken: "tok-1",
    supplierPricingLockedAt: null,
    supplierSubmittedByUserId: null,
    supplierSubmittedByName: null,
    supplierSubmittedAt: null,
    customerName: "คุณแหม่ม",
    customerPhone: "0932896292",
    customerType: "INDIVIDUAL",
    taxCompanyName: "",
    taxId: "",
    taxAddress: "",
    vatRate: 0,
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
        skuSnapshot: "SKU-1",
        productNameSnapshot: "พอร์คชอป KP บาร์บีคิว",
        unitLabel: "ชิ้น",
        itemNote: "",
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

describe("supplier-slip-import.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uploads slip image, parses via Gemini, and matches PO items", async () => {
    mockTx.purchaseOrder.findUnique.mockResolvedValue(makeQuickPoRow());
    mockSaveUpload.mockResolvedValue({ url: "/api/uploads/slip-1.webp" });
    mockParseGemini.mockResolvedValue({
      status: "OK",
      message: "อ่านเอกสารบิลสำเร็จ (2 รายการ)",
      data: {
        receiptNo: "T02003",
        printedAt: "03-12-2569 10:53",
        subtotalBaht: 244,
        discountLabel: "ลด10%",
        discountBaht: 24.4,
        grandTotalBaht: 219.6,
        totalQty: 3,
        items: [
          { name: "พอร์คชอปKPบาร์บีคิว(ราคาส่ง)", qty: 2, unitPriceBaht: 62, lineTotalBaht: 124 },
          { name: "ลังโฟม+ค่าส่งถึงบ้าน(ราคา)", qty: 1, unitPriceBaht: 120, lineTotalBaht: 120 },
        ],
      },
    });

    const result = await parseSupplierSlipForPo("po-1", "data:image/jpeg;base64,AAAA");
    expect(result.supplierSlipUrl).toBe("/api/uploads/slip-1.webp");
    expect(result.matchResult?.detectedShippingBaht).toBe(120);
    expect(result.matchResult?.lines[0]?.matchedPoItemId).toBe("item-1");
  });

  it("imports updated + added items with shipping, discount, and note into PRICE_SUBMITTED", async () => {
    const basePo = makeQuickPoRow();
    mockTx.purchaseOrder.findUnique.mockResolvedValue(basePo);
    mockTx.purchaseOrderItem.update.mockResolvedValue({});
    mockTx.purchaseOrderItem.create.mockResolvedValue({});
    mockTx.purchaseOrder.update.mockImplementation(async ({ data }) =>
      makeQuickPoRow({ ...data })
    );

    const updated = await importSupplierSlipPricingForPo(
      "po-1",
      {
        supplierSlipUrl: "/api/uploads/slip-1.webp",
        supplierReceiptNo: "T02003",
        supplierShippingBaht: 120,
        supplierDiscountBaht: 24.4,
        note: "โรงงานส่งรถเย็นรอบเช้า",
        updatedItems: [{ itemId: "item-1", orderedQty: 2, unitCostBaht: 62 }],
        addedItems: [
          {
            productName: "มันบดพร้อมเกรวี่",
            unitLabel: "ชิ้น",
            itemNote: "เพิ่มจากบิลโรงงาน",
            orderedQty: 1,
            unitCostBaht: 25,
          },
        ],
      },
      { userId: "admin-1", name: "Admin A" }
    );

    expect(updated.status).toBe("PRICE_SUBMITTED");
    expect(updated.supplierShippingBaht).toBe(120);
    expect(updated.supplierDiscountBaht).toBe(24.4);
    expect(updated.supplierReceiptNo).toBe("T02003");
    // 2*62 (124) + 1*25 (25) + 120 shipping - 24.4 discount = 244.6
    expect(updated.totalCostBaht).toBe(244.6);
    expect(mockTx.purchaseOrderItem.create).toHaveBeenCalledTimes(1);
  });

  it("blocks slip import once supplier pricing is locked", async () => {
    mockTx.purchaseOrder.findUnique.mockResolvedValue(
      makeQuickPoRow({
        status: "WAITING_CUSTOMER_PAYMENT",
        supplierPricingLockedAt: new Date("2026-12-02T00:00:00.000Z"),
      })
    );

    await expect(
      importSupplierSlipPricingForPo(
        "po-1",
        {
          supplierReceiptNo: "T02003",
          supplierShippingBaht: 0,
          supplierDiscountBaht: 0,
          updatedItems: [{ itemId: "item-1", orderedQty: 2, unitCostBaht: 62 }],
          addedItems: [],
        },
        { userId: "admin-1", name: "Admin A" }
      )
    ).rejects.toThrow(/ล็อกราคาแล้ว/);
  });

  it("subtracts supplierDiscountBaht when computing net cost and profit", () => {
    const totals = calculateQuickPoCustomerTotals({
      items: [{ orderedQty: 2, unitCostBaht: 100, sellUnitPriceBaht: 120 }],
      customerType: "INDIVIDUAL",
      customerShippingBaht: 120,
      supplierShippingBaht: 120,
      supplierDiscountBaht: 32,
    });
    expect(totals.supplierTotalCostBaht).toBe(288); // 200 + 120 - 32
    expect(totals.customerTotalBaht).toBe(360); // 240 + 120
    expect(totals.estimatedProfitBaht).toBe(72); // 360 - 288
  });
});
