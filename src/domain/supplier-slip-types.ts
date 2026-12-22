import { roundBaht } from "./money";

export interface ParsedSupplierSlipLine {
  name: string;
  qty: number;
  unitPriceBaht: number;
  lineTotalBaht: number;
}

export interface ParsedSupplierSlipData {
  receiptNo: string;
  printedAt: string;
  customerName?: string;
  customerPhone?: string;
  subtotalBaht: number;
  discountLabel: string;
  discountBaht: number;
  grandTotalBaht: number;
  totalQty: number;
  items: ParsedSupplierSlipLine[];
}

export interface SlipMathVerification {
  isBalanced: boolean;
  computedItemsSumBaht: number;
  computedTotalQty: number;
  computedGrandTotalBaht: number;
  warnings: string[];
}

export type SlipLineImportAction = "UPDATE_ITEM" | "ADD_ITEM" | "SHIPPING" | "SKIP";

export interface MatchedSlipLine {
  index: number;
  receiptName: string;
  qty: number;
  unitPriceBaht: number;
  lineTotalBaht: number;
  action: SlipLineImportAction;
  matchedPoItemId: string | null;
  matchScore: number;
}

export interface PoItemMatchTarget {
  id: string;
  productNameSnapshot: string;
  orderedQty: number;
  unitLabel: string;
}

export interface SupplierSlipMatchResult {
  mathCheck: SlipMathVerification;
  lines: MatchedSlipLine[];
  detectedShippingBaht: number;
  unmatchedPoItemIds: string[];
}

export function verifySlipMath(parsed: ParsedSupplierSlipData): SlipMathVerification {
  const computedItemsSumBaht = roundBaht(
    parsed.items.reduce((sum, item) => sum + Math.max(0, item.lineTotalBaht), 0)
  );
  const computedTotalQty = parsed.items.reduce(
    (sum, item) => sum + Math.max(0, Math.floor(item.qty)),
    0
  );
  const computedGrandTotalBaht = roundBaht(
    Math.max(0, parsed.subtotalBaht - Math.max(0, parsed.discountBaht))
  );

  const warnings: string[] = [];
  if (parsed.totalQty > 0 && computedTotalQty !== parsed.totalQty) {
    warnings.push(
      `จำนวนรวมแต่ละบรรทัด (${computedTotalQty}) ไม่ตรงกับยอดรวมท้ายบิล (${parsed.totalQty})`
    );
  }
  if (parsed.subtotalBaht > 0 && Math.abs(computedItemsSumBaht - parsed.subtotalBaht) > 0.05) {
    warnings.push(
      `ผลรวมราคารายการ (${computedItemsSumBaht.toFixed(2)}) ไม่ตรงกับยอดรวมหน้าบิล (${parsed.subtotalBaht.toFixed(2)})`
    );
  }
  if (
    parsed.grandTotalBaht > 0 &&
    Math.abs(computedGrandTotalBaht - parsed.grandTotalBaht) > 0.05
  ) {
    warnings.push(
      `ยอดรวมหักส่วนลด (${computedGrandTotalBaht.toFixed(2)}) ไม่ตรงกับยอดสุทธิท้ายบิล (${parsed.grandTotalBaht.toFixed(2)})`
    );
  }

  return {
    isBalanced: warnings.length === 0,
    computedItemsSumBaht,
    computedTotalQty,
    computedGrandTotalBaht,
    warnings,
  };
}
