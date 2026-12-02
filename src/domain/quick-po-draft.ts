import {
  formatInitialDecimal,
  parseDecimalValue,
  parsePositiveIntValue,
} from "./numeric-input";
import {
  calculateQuickPoDraftTotals,
  resolveQuickPoReferencePrice,
  summarizeQuickPoUnits,
  type CustomerType,
  type PoUnitOption,
  type QuickPoDraftTotals,
  type QuickPoUnitSummary,
} from "./quick-po";

export interface CatalogProductForDraft {
  id: string;
  sku: string;
  name: string;
  packSize?: number;
  wholesalePriceBaht?: number;
}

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

export function resolveEffectivePoCategory(
  selectedCategoryId: string,
  query: string
): string {
  if (selectedCategoryId.trim().length > 0) return selectedCategoryId;
  return query.trim().length > 0 ? "ALL" : "";
}

export function upsertCatalogDraftRow(
  prev: QuickOrderDraftRow[],
  prod: CatalogProductForDraft,
  unit: PoUnitOption,
  qtyToAdd = 1
): QuickOrderDraftRow[] {
  const safeAdd = Math.max(1, Math.floor(qtyToAdd || 1));
  const existing = prev.find((r) => r.productId === prod.id);
  if (existing) {
    const nextQty = parsePositiveIntValue(existing.qtyText, 1) + safeAdd;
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
      qtyText: String(safeAdd),
      unitLabel: unit,
      unitPriceText: formatInitialDecimal(refPrice),
      hasCatalogRefPrice: refPrice > 0,
      itemNote: "",
    },
  ];
}

export function adjustCatalogDraftQty(
  prev: QuickOrderDraftRow[],
  productId: string,
  delta: number
): QuickOrderDraftRow[] {
  const target = prev.find((r) => r.productId === productId);
  if (!target) return prev;
  const currentQty = parsePositiveIntValue(target.qtyText, 1);
  const nextQty = currentQty + Math.trunc(delta);
  if (nextQty <= 0) {
    return prev.filter((r) => r.productId !== productId);
  }
  return prev.map((r) =>
    r.productId === productId ? { ...r, qtyText: String(nextQty) } : r
  );
}

export function switchCatalogDraftUnit(
  prev: QuickOrderDraftRow[],
  productId: string,
  unit: PoUnitOption
): QuickOrderDraftRow[] {
  return prev.map((r) =>
    r.productId === productId ? { ...r, unitLabel: unit } : r
  );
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

export function buildKeyedProductMap(
  rows: readonly QuickOrderDraftRow[]
): Map<string, KeyedSummaryBadge> {
  const map = new Map<string, KeyedSummaryBadge>();
  for (const row of rows) {
    if (row.productId) {
      map.set(row.productId, {
        qty: parsePositiveIntValue(row.qtyText, 1),
        unitLabel: row.unitLabel,
      });
    }
  }
  return map;
}

export function computeDraftSummaryAndTotals(
  rows: readonly QuickOrderDraftRow[],
  customerType: CustomerType
): { summary: QuickPoUnitSummary; totals: QuickPoDraftTotals } {
  const normalized = rows.map((r) => ({
    orderedQty: parsePositiveIntValue(r.qtyText, 1),
    unitLabel: r.unitLabel,
    unitCostBaht: parseDecimalValue(r.unitPriceText),
  }));
  return {
    summary: summarizeQuickPoUnits(normalized),
    totals: calculateQuickPoDraftTotals(normalized, customerType),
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
