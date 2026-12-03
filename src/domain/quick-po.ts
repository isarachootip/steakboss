import { multiplyBaht, roundBaht } from "./money";

export type PoMode = "STANDARD" | "QUICK_QUOTE";
export type CustomerType = "INDIVIDUAL" | "CORPORATE";
export type CustomerPaymentStatus =
  | "NONE"
  | "PENDING"
  | "SLIP_SUBMITTED"
  | "VERIFIED"
  | "REJECTED";

export const CORPORATE_VAT_RATE = 0.07;
export const DEFAULT_QUICK_PO_SUPPLIER = "บริษัท SteakBoss";
export const PO_UNIT_OPTIONS = ["ชิ้น", "แพ็ค"] as const;
export type PoUnitOption = (typeof PO_UNIT_OPTIONS)[number];
export const DEFAULT_QUICK_PO_UNIT: PoUnitOption = "ชิ้น";

export function resolveStockDeltaPieces(
  receivedQty: number,
  unitLabel: string,
  packSize?: number | null
): number {
  const safeQty = Math.max(0, Math.floor(receivedQty));
  if (unitLabel.trim() === "แพ็ค" && packSize && packSize > 1) {
    return safeQty * Math.floor(packSize);
  }
  return safeQty;
}

export interface QuickPoUnitSummary {
  lineCount: number;
  totalPieces: number;
  totalPacks: number;
  otherCount: number;
}

export function summarizeQuickPoUnits(
  items: ReadonlyArray<{ orderedQty: number; unitLabel: string }>
): QuickPoUnitSummary {
  let totalPieces = 0;
  let totalPacks = 0;
  let otherCount = 0;
  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.orderedQty || 0));
    const unit = item.unitLabel.trim();
    if (unit === "ชิ้น") totalPieces += qty;
    else if (unit === "แพ็ค") totalPacks += qty;
    else otherCount += qty;
  }
  return {
    lineCount: items.length,
    totalPieces,
    totalPacks,
    otherCount,
  };
}

export interface QuickPoSellLineInput {
  orderedQty: number;
  unitCostBaht: number;
  sellUnitPriceBaht: number;
}

export interface QuickPoCustomerTotals {
  sellLineTotals: number[];
  customerSubtotalBaht: number;
  customerShippingBaht: number;
  customerDiscountBaht: number;
  taxableBaseBaht: number;
  vatRate: number;
  vatAmountBaht: number;
  customerTotalBaht: number;
  supplierTotalCostBaht: number;
  estimatedProfitBaht: number;
}

export function resolveVatRate(customerType: CustomerType): number {
  return customerType === "CORPORATE" ? CORPORATE_VAT_RATE : 0;
}

export function calculateQuickPoCustomerTotals(params: {
  items: readonly QuickPoSellLineInput[];
  customerType: CustomerType;
  customerShippingBaht?: number;
  customerDiscountBaht?: number;
  supplierShippingBaht?: number;
  supplierDiscountBaht?: number;
}): QuickPoCustomerTotals {
  const sellLineTotals = params.items.map((item) =>
    roundBaht(multiplyBaht(item.sellUnitPriceBaht, item.orderedQty))
  );
  const customerSubtotalBaht = roundBaht(
    sellLineTotals.reduce((sum, lineTotal) => sum + lineTotal, 0)
  );
  const customerShippingBaht = roundBaht(Math.max(0, params.customerShippingBaht ?? 0));
  const customerDiscountBaht = roundBaht(Math.max(0, params.customerDiscountBaht ?? 0));
  const taxableBaseBaht = roundBaht(
    Math.max(0, customerSubtotalBaht + customerShippingBaht - customerDiscountBaht)
  );
  const vatRate = resolveVatRate(params.customerType);
  const vatAmountBaht = vatRate > 0 ? roundBaht(taxableBaseBaht * vatRate) : 0;
  const customerTotalBaht = roundBaht(taxableBaseBaht + vatAmountBaht);

  const itemsCostBaht = roundBaht(
    params.items.reduce(
      (sum, item) => sum + roundBaht(multiplyBaht(item.unitCostBaht, item.orderedQty)),
      0
    )
  );
  const supplierTotalCostBaht = roundBaht(
    Math.max(0, itemsCostBaht + Math.max(0, params.supplierShippingBaht ?? 0) - Math.max(0, params.supplierDiscountBaht ?? 0))
  );
  const estimatedProfitBaht = roundBaht(taxableBaseBaht - supplierTotalCostBaht);

  return {
    sellLineTotals,
    customerSubtotalBaht,
    customerShippingBaht,
    customerDiscountBaht,
    taxableBaseBaht,
    vatRate,
    vatAmountBaht,
    customerTotalBaht,
    supplierTotalCostBaht,
    estimatedProfitBaht,
  };
}

export interface QuickPoDraftTotals {
  lineTotals: number[];
  subtotalBaht: number;
  vatRate: number;
  vatAmountBaht: number;
  grandTotalBaht: number;
  pricedCount: number;
  unpricedCount: number;
}

export function resolveQuickPoReferencePrice(wholesalePriceBaht?: number | null): number {
  if (typeof wholesalePriceBaht !== "number" || !Number.isFinite(wholesalePriceBaht) || wholesalePriceBaht <= 0) {
    return 0;
  }
  return roundBaht(wholesalePriceBaht);
}

export function calculateQuickPoDraftTotals(
  items: ReadonlyArray<{ orderedQty: number; unitCostBaht: number }>,
  customerType: CustomerType
): QuickPoDraftTotals {
  let pricedCount = 0;
  const lineTotals = items.map((item) => {
    const unit = Number.isFinite(item.unitCostBaht) && item.unitCostBaht > 0 ? roundBaht(item.unitCostBaht) : 0;
    const qty = Math.max(0, Math.floor(item.orderedQty || 0));
    if (unit > 0) pricedCount += 1;
    return roundBaht(multiplyBaht(unit, qty));
  });
  const subtotalBaht = roundBaht(lineTotals.reduce((sum, val) => sum + val, 0));
  const vatRate = resolveVatRate(customerType);
  const vatAmountBaht = vatRate > 0 ? roundBaht(subtotalBaht * vatRate) : 0;
  return {
    lineTotals,
    subtotalBaht,
    vatRate,
    vatAmountBaht,
    grandTotalBaht: roundBaht(subtotalBaht + vatAmountBaht),
    pricedCount,
    unpricedCount: items.length - pricedCount,
  };
}

export function canSupplierSubmitPrice(
  status: string,
  supplierPricingLockedAt: Date | string | null | undefined
): boolean {
  if (supplierPricingLockedAt) return false;
  return status === "WAITING_SUPPLIER_PRICE" || status === "PRICE_SUBMITTED";
}

export function canAdminApproveQuickPoPrice(status: string): boolean {
  return status === "PRICE_SUBMITTED";
}

export function canCustomerSubmitPoSlip(
  status: string,
  customerPaymentStatus: string
): boolean {
  if (status !== "WAITING_CUSTOMER_PAYMENT") return false;
  return customerPaymentStatus !== "VERIFIED";
}

export function canAdminReviewPoSlip(
  status: string,
  customerPaymentStatus: string,
  hasSlipUrl: boolean
): boolean {
  if (status !== "WAITING_CUSTOMER_PAYMENT") return false;
  return hasSlipUrl && customerPaymentStatus !== "VERIFIED";
}
