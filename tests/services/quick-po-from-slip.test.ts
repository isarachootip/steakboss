import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockTx, mockSaveUpload, mockParseGemini } = vi.hoisted(() => ({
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

import { createQuickPoFromSlipSchema } from "@/schemas/quick-po-from-slip.schema";
import {
  createQuickPoFromSlip,
  parseSlipForNewQuickPo,
} from "@/services/quick-po-from-slip.service";
import { appendSlipReferenceToNote } from "@/components/admin/quick-po-slip-draft";

interface MockPoItemInput {
  productId: string | null;
  skuSnapshot: string;
  productNameSnapshot: string;
  unitLabel: string;
  itemNote: string;
  orderedQty: number;
  receivedQty: number;
  unitCostBaht: number;
  lineTotalBaht: number;
  sellUnitPriceBaht: number;
  sellLineTotalBaht: number;
}

function buildMockCreatedPo(data: Record<string, unknown>) {
  const itemsCreate = (data.items as { create: MockPoItemInput[] }).create;
  return {
    id: "po-new-1",
    ...data,
    supplierPricingToken: null,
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
    items: itemsCreate.map((it, i) => ({
      id: `item-${i + 1}`,
      purchaseOrderId: "po-new-1",
      product: it.productId
        ? {
            id: it.productId,
            sku: it.skuSnapshot,
            name: it.productNameSnapshot,
            stockQty: 0,
            weightGrams: 0,
            packSize: 1,
          }
        : null,
      ...it,
    })),
  };
}

describe("quick-po-from-slip.service (Stock PO from Order Slip)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates payload without customer fields and defaults receiveImmediately to false", () => {
    const parsed = createQuickPoFromSlipSchema.parse({
      supplierName: "บริษัท SteakBoss",
      expectedDate: "2026-12-25",
      items: [{ productId: "p-1", orderedQty: 10, unitCostBaht: 9 }],
    });
    expect(parsed.receiveImmediately).toBe(false);
    expect(parsed.supplierName).toBe("บริษัท SteakBoss");
  });

  it("appends OCR member reference into PO note cleanly without duplication", () => {
    expect(appendSlipReferenceToNote("", "คุณแหม่ม", "09xxxx6292")).toBe(
      "อ้างอิงชื่อบนบิล: คุณแหม่ม (09xxxx6292)"
    );
    const existing = "อ้างอิงชื่อบนบิล: คุณแหม่ม (09xxxx6292)";
    expect(appendSlipReferenceToNote(existing, "คุณแหม่ม", "09xxxx6292")).toBe(existing);
    expect(appendSlipReferenceToNote("สั่งรอบเช้า", "คุณแหม่ม", "")).toBe(
      "สั่งรอบเช้า\nอ้างอิงชื่อบนบิล: คุณแหม่ม"
    );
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

  it("creates STANDARD Stock PO in OPEN status with freebies, shipping expense, and discount", async () => {
    mockTx.product.findMany.mockResolvedValue([
      { id: "p-1", sku: "SB-MINI-CHK", name: "มินิสเต๊กไก่", isBundle: false },
    ]);
    mockTx.purchaseOrder.findFirst.mockResolvedValue(null);
    mockTx.purchaseOrder.create.mockImplementation(async ({ data }) => buildMockCreatedPo(data));

    const created = await createQuickPoFromSlip(
      {
        supplierName: "บริษัท SteakBoss",
        expectedDate: new Date("2026-12-25T00:00:00.000Z"),
        note: "อ้างอิงชื่อบนบิล: คุณแหม่ม",
        supplierSlipUrl: "/api/uploads/order-t02004.webp",
        supplierReceiptNo: "T02004",
        supplierShippingBaht: 80,
        supplierDiscountBaht: 20,
        receiveImmediately: false,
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

    expect(created.poMode).toBe("STANDARD");
    expect(created.status).toBe("OPEN");
    expect(created.customerName).toBe("");
    expect(created.supplierShippingBaht).toBe(80);
    expect(created.supplierDiscountBaht).toBe(20);
    expect(created.totalCostBaht).toBe(150);
    expect(created.supplierReceiptNo).toBe("T02004");
    expect(created.items).toHaveLength(2);
    expect(created.items[1]?.productNameSnapshot).toBe("น้ำซอสข้าวผัดสเต็ก30g");
    expect(created.items[1]?.unitCostBaht).toBe(0);
    expect(created.items[1]?.sellUnitPriceBaht).toBe(0);
    expect(mockTx.goodsReceipt.create).not.toHaveBeenCalled();
  });

  it("creates STANDARD Stock PO and immediately posts GRN + stock movement when receiveImmediately is true", async () => {
    mockTx.product.findMany.mockResolvedValue([
      { id: "p-1", sku: "SB-MINI-CHK", name: "มินิสเต๊กไก่", isBundle: false },
    ]);
    mockTx.purchaseOrder.findFirst.mockResolvedValue(null);
    let createdPoRow: ReturnType<typeof buildMockCreatedPo> | null = null;
    mockTx.purchaseOrder.create.mockImplementation(async ({ data }) => {
      createdPoRow = buildMockCreatedPo(data);
      return createdPoRow;
    });
    mockTx.purchaseOrder.findUnique.mockImplementation(async () => createdPoRow);
    mockTx.goodsReceipt.findFirst.mockResolvedValue(null);
    mockTx.goodsReceipt.create.mockResolvedValue({ id: "grn-1" });
    mockTx.purchaseOrderItem.update.mockResolvedValue({});
    mockTx.product.update.mockResolvedValue({});
    mockTx.stockMovement.create.mockResolvedValue({});
    mockTx.purchaseOrder.update.mockImplementation(async ({ data }) => ({
      ...createdPoRow!,
      status: data.status,
      closedAt: data.closedAt,
      items: createdPoRow!.items.map((it) => ({ ...it, receivedQty: it.orderedQty })),
      receipts: [
        {
          id: "grn-1",
          receiptNo: "GRN-202612-0001",
          deliveryNoteNo: "T02004",
          note: "รับสินค้าเข้าสต็อกทันทีจากใบ Order",
          status: "POSTED",
          receivedById: "admin-1",
          voidedById: null,
          voidReason: null,
          voidedAt: null,
          receivedAt: new Date("2026-12-22T00:00:00.000Z"),
          items: [],
        },
      ],
    }));

    const created = await createQuickPoFromSlip(
      {
        supplierName: "บริษัท SteakBoss",
        expectedDate: new Date("2026-12-25T00:00:00.000Z"),
        note: "",
        supplierSlipUrl: "/api/uploads/order-t02004.webp",
        supplierReceiptNo: "T02004",
        supplierShippingBaht: 80,
        supplierDiscountBaht: 0,
        receiveImmediately: true,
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

    expect(created.poMode).toBe("STANDARD");
    expect(created.status).toBe("RECEIVED");
    expect(created.receipts).toHaveLength(1);
    expect(mockTx.goodsReceipt.create).toHaveBeenCalledTimes(1);
    expect(mockTx.product.update).toHaveBeenCalledTimes(1);
    expect(mockTx.product.update).toHaveBeenCalledWith({
      where: { id: "p-1" },
      data: { stockQty: { increment: 10 }, costBaht: 9 },
    });
    expect(mockTx.stockMovement.create).toHaveBeenCalledTimes(1);
    expect(mockTx.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          productId: "p-1",
          deltaQty: 10,
          type: "RESTOCK",
        }),
      })
    );
  });
});
