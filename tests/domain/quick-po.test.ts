import { describe, expect, it } from "vitest";
import {
  calculateQuickPoCustomerTotals,
  calculateQuickPoDraftTotals,
  canAdminApproveQuickPoPrice,
  canAdminReviewPoSlip,
  canCustomerSubmitPoSlip,
  canSupplierSubmitPrice,
  CORPORATE_VAT_RATE,
  resolveQuickPoReferencePrice,
  resolveStockDeltaPieces,
  summarizeQuickPoUnits,
} from "@/domain/quick-po";
import {
  canCancelPurchaseOrder,
  validateVoidStockAvailability,
} from "@/domain/purchase-order";
import { createQuickPoSchema } from "@/schemas/quick-po.schema";

describe("quick-po domain logic", () => {
  it("calculates INDIVIDUAL totals with 0% VAT and accurate profit", () => {
    const res = calculateQuickPoCustomerTotals({
      items: [
        { orderedQty: 10, unitCostBaht: 100, sellUnitPriceBaht: 120 },
        { orderedQty: 3, unitCostBaht: 55.5, sellUnitPriceBaht: 55.5 },
      ],
      customerType: "INDIVIDUAL",
      customerShippingBaht: 100,
      customerDiscountBaht: 50,
      supplierShippingBaht: 60,
    });

    expect(res.sellLineTotals).toEqual([1200, 166.5]);
    expect(res.customerSubtotalBaht).toBe(1366.5);
    expect(res.taxableBaseBaht).toBe(1416.5);
    expect(res.vatRate).toBe(0);
    expect(res.vatAmountBaht).toBe(0);
    expect(res.customerTotalBaht).toBe(1416.5);
    expect(res.supplierTotalCostBaht).toBe(1226.5);
    expect(res.estimatedProfitBaht).toBe(190);
  });

  it("calculates CORPORATE totals with 7% VAT excluded accurately", () => {
    const res = calculateQuickPoCustomerTotals({
      items: [{ orderedQty: 5, unitCostBaht: 200, sellUnitPriceBaht: 250 }],
      customerType: "CORPORATE",
      customerShippingBaht: 0,
      customerDiscountBaht: 0,
    });

    expect(res.customerSubtotalBaht).toBe(1250);
    expect(res.vatRate).toBe(CORPORATE_VAT_RATE);
    expect(res.vatAmountBaht).toBe(87.5);
    expect(res.customerTotalBaht).toBe(1337.5);
    expect(res.estimatedProfitBaht).toBe(250);
  });

  it("enforces supplier lock and workflow state guards", () => {
    expect(canSupplierSubmitPrice("WAITING_SUPPLIER_PRICE", null)).toBe(true);
    expect(canSupplierSubmitPrice("PRICE_SUBMITTED", null)).toBe(true);
    expect(canSupplierSubmitPrice("PRICE_SUBMITTED", new Date())).toBe(false);
    expect(canSupplierSubmitPrice("WAITING_CUSTOMER_PAYMENT", new Date())).toBe(false);
    expect(canSupplierSubmitPrice("OPEN", null)).toBe(false);

    expect(canAdminApproveQuickPoPrice("PRICE_SUBMITTED")).toBe(true);
    expect(canAdminApproveQuickPoPrice("WAITING_SUPPLIER_PRICE")).toBe(false);

    expect(canCustomerSubmitPoSlip("WAITING_CUSTOMER_PAYMENT", "PENDING")).toBe(true);
    expect(canCustomerSubmitPoSlip("WAITING_CUSTOMER_PAYMENT", "REJECTED")).toBe(true);
    expect(canCustomerSubmitPoSlip("WAITING_CUSTOMER_PAYMENT", "VERIFIED")).toBe(false);
    expect(canCustomerSubmitPoSlip("OPEN", "PENDING")).toBe(false);

    expect(canAdminReviewPoSlip("WAITING_CUSTOMER_PAYMENT", "SLIP_SUBMITTED", true)).toBe(true);
    expect(canAdminReviewPoSlip("WAITING_CUSTOMER_PAYMENT", "PENDING", false)).toBe(false);

    expect(canCancelPurchaseOrder("WAITING_SUPPLIER_PRICE", false)).toBe(true);
    expect(canCancelPurchaseOrder("PRICE_SUBMITTED", false)).toBe(true);
    expect(canCancelPurchaseOrder("WAITING_CUSTOMER_PAYMENT", false)).toBe(true);
  });

  it("skips stock availability check for free-text items (productId === null) during GRN void", () => {
    const stockMap = new Map<string, number>([["prod-1", 5]]);
    const res = validateVoidStockAvailability(
      [
        { productId: null, skuSnapshot: "CUSTOM", receivedQty: 99 },
        { productId: "prod-1", skuSnapshot: "SKU-1", receivedQty: 5 },
      ],
      stockMap
    );
    expect(res).toEqual({ ok: true });
  });

  it("validates createQuickPoSchema for catalog + free-text items and corporate tax fields", () => {
    const valid = createQuickPoSchema.safeParse({
      supplierName: "บริษัท SteakBoss",
      expectedDate: "2026-12-10",
      customerName: "บจก. ทดสอบ",
      customerType: "CORPORATE",
      taxCompanyName: "บจก. ทดสอบ จำกัด",
      taxId: "0105559999999",
      items: [
        { productId: "prod-1", orderedQty: 5 },
        { customName: "เนื้อริบอายพิเศษ (ตัดตามสั่ง)", orderedQty: 2, unitLabel: "กก." },
      ],
    });
    expect(valid.success).toBe(true);

    const missingTaxCompany = createQuickPoSchema.safeParse({
      expectedDate: "2026-12-10",
      customerName: "บจก. ทดสอบ",
      customerType: "CORPORATE",
      items: [{ customName: "เนื้อริบอายพิเศษ", orderedQty: 2 }],
    });
    expect(missingTaxCompany.success).toBe(false);
  });

  it("converts pack units to pieces using packSize and summarizes ชิ้น/แพ็ค counts", () => {
    expect(resolveStockDeltaPieces(3, "ชิ้น", 5)).toBe(3);
    expect(resolveStockDeltaPieces(2, "แพ็ค", 5)).toBe(10);
    expect(resolveStockDeltaPieces(4, "แพ็ค", 1)).toBe(4);
    expect(resolveStockDeltaPieces(4, "แพ็ค", null)).toBe(4);

    const summary = summarizeQuickPoUnits([
      { orderedQty: 10, unitLabel: "ชิ้น" },
      { orderedQty: 3, unitLabel: "แพ็ค" },
      { orderedQty: 5, unitLabel: "ชิ้น" },
      { orderedQty: 2, unitLabel: "กก." },
    ]);
    expect(summary).toEqual({
      lineCount: 4,
      totalPieces: 15,
      totalPacks: 3,
      otherCount: 2,
    });
  });

  it("resolves reference price from wholesalePriceBaht and calculates draft grand totals", () => {
    expect(resolveQuickPoReferencePrice(52.5)).toBe(52.5);
    expect(resolveQuickPoReferencePrice(0)).toBe(0);
    expect(resolveQuickPoReferencePrice(-10)).toBe(0);
    expect(resolveQuickPoReferencePrice(null)).toBe(0);
    expect(resolveQuickPoReferencePrice(undefined)).toBe(0);

    const individual = calculateQuickPoDraftTotals(
      [
        { orderedQty: 10, unitCostBaht: 52 },
        { orderedQty: 3, unitCostBaht: 0 },
        { orderedQty: 2, unitCostBaht: 85.5 },
      ],
      "INDIVIDUAL"
    );
    expect(individual).toEqual({
      lineTotals: [520, 0, 171],
      subtotalBaht: 691,
      vatRate: 0,
      vatAmountBaht: 0,
      grandTotalBaht: 691,
      pricedCount: 2,
      unpricedCount: 1,
    });

    const corporate = calculateQuickPoDraftTotals(
      [{ orderedQty: 4, unitCostBaht: 250 }],
      "CORPORATE"
    );
    expect(corporate).toEqual({
      lineTotals: [1000],
      subtotalBaht: 1000,
      vatRate: CORPORATE_VAT_RATE,
      vatAmountBaht: 70,
      grandTotalBaht: 1070,
      pricedCount: 1,
      unpricedCount: 0,
    });

    const parsed = createQuickPoSchema.safeParse({
      expectedDate: "2026-12-10",
      customerName: "ร้านสเต๊กทดสอบ",
      items: [
        { productId: "prod-1", orderedQty: 5, unitCostBaht: 52.5 },
        { customName: "ของสั่งพิเศษ", orderedQty: 2 },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.items[0]?.unitCostBaht).toBe(52.5);
      expect(parsed.data.items[1]?.unitCostBaht).toBe(0);
    }
  });
});
