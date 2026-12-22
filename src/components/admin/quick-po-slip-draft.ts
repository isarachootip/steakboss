import { multiplyBaht, roundBaht } from "@/domain/money";
import {
  isFreebieSlipLine,
  type NewQuickPoSlipLineAction,
  type QuickPoSlipCatalogMatchResult,
} from "@/domain/quick-po-slip-matcher";

export interface EditableNewQuickPoSlipRow {
  key: string;
  receiptName: string;
  action: NewQuickPoSlipLineAction;
  matchedProductId: string | null;
  qty: number;
  unitCostBaht: number;
  unitLabel: string;
  itemNote: string;
  isFreebie: boolean;
  matchScore: number;
}

export function buildNewQuickPoSlipRows(
  matchResult: QuickPoSlipCatalogMatchResult
): EditableNewQuickPoSlipRow[] {
  const stamp = Date.now();
  return matchResult.lines.map((line, idx) => ({
    key: `new-qpo-${idx}-${stamp}`,
    receiptName: line.receiptName,
    action: line.action,
    matchedProductId: line.matchedProductId,
    qty: line.qty,
    unitCostBaht: line.unitPriceBaht,
    unitLabel: "ชิ้น",
    itemNote: line.isFreebie ? "ของแถมจากใบ Order" : "",
    isFreebie: line.isFreebie,
    matchScore: line.matchScore,
  }));
}

export function createEmptyNewQuickPoSlipRow(): EditableNewQuickPoSlipRow {
  return {
    key: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    receiptName: "",
    action: "IMPORT_CUSTOM",
    matchedProductId: null,
    qty: 1,
    unitCostBaht: 0,
    unitLabel: "ชิ้น",
    itemNote: "",
    isFreebie: true,
    matchScore: 0,
  };
}

export interface NewQuickPoSlipPreviewTotals {
  itemsSubtotalBaht: number;
  netTotalCostBaht: number;
  catalogCount: number;
  customCount: number;
  freebieCount: number;
  duplicateProductIds: string[];
}

export function computeNewQuickPoSlipTotals(
  rows: ReadonlyArray<EditableNewQuickPoSlipRow>,
  supplierShippingBaht: number,
  supplierDiscountBaht: number
): NewQuickPoSlipPreviewTotals {
  let itemsSubtotalBaht = 0;
  let catalogCount = 0;
  let customCount = 0;
  let freebieCount = 0;
  const seenProductIds = new Set<string>();
  const duplicateProductIds: string[] = [];

  for (const row of rows) {
    if (row.action === "SHIPPING" || row.action === "SKIP") continue;
    const qty = Math.max(1, Math.floor(row.qty || 1));
    const lineTotal = roundBaht(multiplyBaht(row.unitCostBaht || 0, qty));

    if (row.action === "IMPORT_CATALOG" && row.matchedProductId) {
      if (seenProductIds.has(row.matchedProductId)) {
        duplicateProductIds.push(row.matchedProductId);
      } else {
        seenProductIds.add(row.matchedProductId);
      }
      catalogCount += 1;
      itemsSubtotalBaht = roundBaht(itemsSubtotalBaht + lineTotal);
      if (isFreebieSlipLine(lineTotal)) freebieCount += 1;
    } else if (row.action === "IMPORT_CUSTOM" && row.receiptName.trim()) {
      customCount += 1;
      itemsSubtotalBaht = roundBaht(itemsSubtotalBaht + lineTotal);
      if (isFreebieSlipLine(lineTotal)) freebieCount += 1;
    }
  }

  const netTotalCostBaht = roundBaht(
    Math.max(
      0,
      itemsSubtotalBaht +
        Math.max(0, supplierShippingBaht || 0) -
        Math.max(0, supplierDiscountBaht || 0)
    )
  );

  return {
    itemsSubtotalBaht,
    netTotalCostBaht,
    catalogCount,
    customCount,
    freebieCount,
    duplicateProductIds,
  };
}

export function appendSlipReferenceToNote(
  currentNote: string,
  parsedCustomerName?: string | null,
  parsedCustomerPhone?: string | null
): string {
  const cleanName = parsedCustomerName?.trim() ?? "";
  const cleanPhone = parsedCustomerPhone?.trim() ?? "";
  if (!cleanName && !cleanPhone) return currentNote;
  const refBody = [cleanName, cleanPhone ? `(${cleanPhone})` : ""]
    .filter(Boolean)
    .join(" ");
  const refLine = `อ้างอิงชื่อบนบิล: ${refBody}`;
  if (currentNote.includes(refLine)) return currentNote;
  const base = currentNote.trim();
  return base ? `${base}\n${refLine}` : refLine;
}

export function buildCreateQuickPoFromSlipItems(
  rows: ReadonlyArray<EditableNewQuickPoSlipRow>
) {
  return rows
    .filter(
      (r) =>
        (r.action === "IMPORT_CATALOG" && r.matchedProductId) ||
        (r.action === "IMPORT_CUSTOM" && r.receiptName.trim())
    )
    .map((r) => ({
      productId: r.action === "IMPORT_CATALOG" ? r.matchedProductId : null,
      customName: r.action === "IMPORT_CUSTOM" ? r.receiptName.trim() : "",
      unitLabel: r.unitLabel.trim() || "ชิ้น",
      itemNote: r.itemNote.trim(),
      orderedQty: Math.max(1, Math.floor(r.qty || 1)),
      unitCostBaht: Math.max(0, Number(r.unitCostBaht) || 0),
    }));
}
