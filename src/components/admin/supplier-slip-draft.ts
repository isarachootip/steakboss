import { multiplyBaht, roundBaht } from "@/domain/money";
import type {
  SlipLineImportAction,
  SupplierSlipMatchResult,
} from "@/domain/supplier-slip-matcher";
import type { PurchaseOrderItemDto } from "@/services/purchase-order-mapper";

export interface EditableSlipRow {
  key: string;
  receiptName: string;
  action: SlipLineImportAction;
  matchedPoItemId: string | null;
  qty: number;
  unitCostBaht: number;
  unitLabel: string;
  itemNote: string;
  matchScore: number;
}

export function createInitialSlipRowsFromPo(
  poItems: ReadonlyArray<PurchaseOrderItemDto>
): EditableSlipRow[] {
  return poItems.map((item, idx) => ({
    key: `po-${item.id}-${idx}`,
    receiptName: item.productNameSnapshot,
    action: "UPDATE_ITEM",
    matchedPoItemId: item.id,
    qty: item.orderedQty,
    unitCostBaht: item.unitCostBaht ?? 0,
    unitLabel: item.unitLabel || "ชิ้น",
    itemNote: item.itemNote || "",
    matchScore: 1,
  }));
}

export function buildSlipRowsFromMatchResult(
  matchResult: SupplierSlipMatchResult,
  poItems: ReadonlyArray<PurchaseOrderItemDto>
): EditableSlipRow[] {
  const poById = new Map(poItems.map((it) => [it.id, it]));
  const rows: EditableSlipRow[] = matchResult.lines.map((line, idx) => {
    const matched = line.matchedPoItemId ? poById.get(line.matchedPoItemId) : undefined;
    return {
      key: `ocr-${idx}-${Date.now()}`,
      receiptName: line.receiptName,
      action: line.action,
      matchedPoItemId: line.matchedPoItemId,
      qty: line.qty,
      unitCostBaht: line.unitPriceBaht,
      unitLabel: matched?.unitLabel || "ชิ้น",
      itemNote: matched?.itemNote || "",
      matchScore: line.matchScore,
    };
  });

  for (const poId of matchResult.unmatchedPoItemIds) {
    const item = poById.get(poId);
    if (!item) continue;
    rows.push({
      key: `unmatched-${item.id}`,
      receiptName: `${item.productNameSnapshot} (ไม่พบบนบิล)`,
      action: "SKIP",
      matchedPoItemId: item.id,
      qty: item.orderedQty,
      unitCostBaht: item.unitCostBaht ?? 0,
      unitLabel: item.unitLabel || "ชิ้น",
      itemNote: item.itemNote || "",
      matchScore: 0,
    });
  }

  return rows;
}

export function createEmptyManualSlipRow(): EditableSlipRow {
  return {
    key: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    receiptName: "",
    action: "ADD_ITEM",
    matchedPoItemId: null,
    qty: 1,
    unitCostBaht: 0,
    unitLabel: "ชิ้น",
    itemNote: "",
    matchScore: 0,
  };
}

export interface SlipImportPreviewTotals {
  itemsSubtotalBaht: number;
  netTotalCostBaht: number;
  updatedCount: number;
  addedCount: number;
  duplicatePoItemIds: string[];
}

export function computeSlipImportPreviewTotals(
  rows: ReadonlyArray<EditableSlipRow>,
  supplierShippingBaht: number,
  supplierDiscountBaht: number
): SlipImportPreviewTotals {
  let itemsSubtotalBaht = 0;
  let updatedCount = 0;
  let addedCount = 0;
  const seenPoIds = new Set<string>();
  const duplicatePoItemIds: string[] = [];

  for (const row of rows) {
    if (row.action === "UPDATE_ITEM" && row.matchedPoItemId) {
      if (seenPoIds.has(row.matchedPoItemId)) {
        duplicatePoItemIds.push(row.matchedPoItemId);
      } else {
        seenPoIds.add(row.matchedPoItemId);
      }
      updatedCount += 1;
      itemsSubtotalBaht = roundBaht(
        itemsSubtotalBaht + multiplyBaht(row.unitCostBaht || 0, Math.max(1, row.qty || 1))
      );
    } else if (row.action === "ADD_ITEM" && row.receiptName.trim()) {
      addedCount += 1;
      itemsSubtotalBaht = roundBaht(
        itemsSubtotalBaht + multiplyBaht(row.unitCostBaht || 0, Math.max(1, row.qty || 1))
      );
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
    updatedCount,
    addedCount,
    duplicatePoItemIds,
  };
}
