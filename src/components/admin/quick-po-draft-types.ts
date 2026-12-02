import {
  formatInitialDecimal,
  parseDecimalValue,
  parsePositiveIntValue,
} from "@/domain/numeric-input";
import {
  DEFAULT_QUICK_PO_SUPPLIER,
  resolveQuickPoReferencePrice,
  type CustomerType,
  type PoUnitOption,
} from "@/domain/quick-po";
import { toDateInputValue, type PoProductOption } from "./po-ui-helpers";

export interface KeyedSummaryBadge {
  qty: number;
  unitLabel: PoUnitOption;
}

export interface QuickOrderDraftRow {
  key: string;
  productId: string | null;
  sku: string;
  name: string;
  packSize?: number;
  qtyText: string;
  unitLabel: PoUnitOption;
  unitPriceText: string;
  hasCatalogRefPrice: boolean;
  itemNote: string;
}

export interface QuickPoCustomerForm {
  customerName: string;
  customerPhone: string;
  supplierName: string;
  expectedDate: string;
  customerType: CustomerType;
  taxCompanyName: string;
  taxId: string;
  taxAddress: string;
  note: string;
}

export function createInitialQuickPoForm(): QuickPoCustomerForm {
  return {
    customerName: "",
    customerPhone: "",
    supplierName: DEFAULT_QUICK_PO_SUPPLIER,
    expectedDate: toDateInputValue(),
    customerType: "INDIVIDUAL",
    taxCompanyName: "",
    taxId: "",
    taxAddress: "",
    note: "",
  };
}

export function upsertCatalogDraftRow(
  prev: QuickOrderDraftRow[],
  prod: PoProductOption,
  unit: PoUnitOption
): QuickOrderDraftRow[] {
  const existing = prev.find((r) => r.productId === prod.id);
  if (existing) {
    const nextQty = parsePositiveIntValue(existing.qtyText, 1) + 1;
    return prev.map((r) =>
      r.productId === prod.id
        ? { ...r, qtyText: String(nextQty), unitLabel: unit }
        : r
    );
  }
  const refPrice = resolveQuickPoReferencePrice(prod.wholesalePriceBaht);
  return [
    ...prev,
    {
      key: `prod-${prod.id}`,
      productId: prod.id,
      sku: prod.sku,
      name: prod.name,
      packSize: prod.packSize,
      qtyText: "1",
      unitLabel: unit,
      unitPriceText: formatInitialDecimal(refPrice),
      hasCatalogRefPrice: refPrice > 0,
      itemNote: "",
    },
  ];
}

export function createCustomDraftRow(
  name: string,
  qty: number,
  unit: PoUnitOption,
  unitCostBaht: number
): QuickOrderDraftRow {
  return {
    key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: null,
    sku: "CUSTOM",
    name,
    qtyText: String(Math.max(1, qty)),
    unitLabel: unit,
    unitPriceText: formatInitialDecimal(unitCostBaht),
    hasCatalogRefPrice: false,
    itemNote: "",
  };
}

export function buildQuickPoPayload(
  form: QuickPoCustomerForm,
  rows: readonly QuickOrderDraftRow[]
) {
  return {
    ...form,
    items: rows.map((r) => ({
      productId: r.productId,
      customName: r.productId ? "" : r.name.trim(),
      orderedQty: parsePositiveIntValue(r.qtyText, 1),
      unitLabel: r.unitLabel,
      unitCostBaht: parseDecimalValue(r.unitPriceText),
      itemNote: r.itemNote.trim(),
    })),
  };
}
