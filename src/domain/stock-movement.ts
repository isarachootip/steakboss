export type StockDirection = "IN" | "OUT";
export type StockDirectionFilter = "ALL" | StockDirection;
export type StockSourceCategory = "PO" | "ORDER" | "ADJUST_IN" | "ADJUST_OUT";
export type StockSourceFilter = "ALL" | StockSourceCategory;
export type StockAdjustMode = "ADJUST_IN" | "ADJUST_OUT" | "SET_COUNT";

export interface NormalizedAdjustment {
  deltaQty: number;
  type: "ADJUST_IN" | "ADJUST_OUT";
  nextStock: number;
}

export interface RawStockMovementRow {
  id: string;
  deltaQty: number;
  type: string;
  reason: string;
  orderNo: string | null;
  purchaseOrderNo: string | null;
  goodsReceiptNo: string | null;
  actorName: string | null;
  poId: string | null;
  createdAt: Date;
}

export interface StockMovementClassification {
  direction: StockDirection;
  sourceCategory: StockSourceCategory;
  typeLabel: string;
  referenceLabel: string | null;
  referenceHref: string | null;
}

export interface EnrichedStockMovementRow extends StockMovementClassification {
  id: string;
  type: string;
  deltaQty: number;
  inQty: number;
  outQty: number;
  balanceAfter: number;
  reason: string;
  orderNo: string | null;
  purchaseOrderNo: string | null;
  goodsReceiptNo: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface StockMovementSummary {
  currentStock: number;
  totalIn: number;
  totalOut: number;
  poIn: number;
  adjustIn: number;
  orderOut: number;
  adjustOut: number;
}

export function normalizeAdjustmentInput(params: {
  mode: StockAdjustMode;
  qty: number;
  currentStock: number;
}): NormalizedAdjustment {
  const qty = Math.floor(params.qty);
  if (!Number.isFinite(qty) || qty < 0) {
    throw new Error("จำนวนต้องเป็นตัวเลขที่ไม่ติดลบ");
  }

  if (params.mode === "ADJUST_IN") {
    if (qty <= 0) throw new Error("กรุณาระบุจำนวนที่เพิ่มอย่างน้อย 1");
    return { deltaQty: qty, type: "ADJUST_IN", nextStock: params.currentStock + qty };
  }

  if (params.mode === "ADJUST_OUT") {
    if (qty <= 0) throw new Error("กรุณาระบุจำนวนที่ตัดอย่างน้อย 1");
    const nextStock = params.currentStock - qty;
    if (nextStock < 0) throw new Error("สต็อกคงเหลือไม่สามารถติดลบได้");
    return { deltaQty: -qty, type: "ADJUST_OUT", nextStock };
  }

  const diff = qty - params.currentStock;
  if (diff === 0) {
    throw new Error("ยอดตรวจนับเท่ากับสต็อกปัจจุบันแล้ว ไม่มีการเปลี่ยนแปลง");
  }
  return {
    deltaQty: diff,
    type: diff > 0 ? "ADJUST_IN" : "ADJUST_OUT",
    nextStock: qty,
  };
}

export function classifyStockMovement(row: {
  type: string;
  deltaQty: number;
  purchaseOrderNo: string | null;
  goodsReceiptNo: string | null;
  orderNo: string | null;
  poId?: string | null;
}): StockMovementClassification {
  const direction: StockDirection = row.deltaQty >= 0 ? "IN" : "OUT";

  if (row.type === "RESTOCK" || row.purchaseOrderNo) {
    const refParts = [row.purchaseOrderNo, row.goodsReceiptNo].filter(Boolean);
    const isOut = row.deltaQty < 0;
    return {
      direction: isOut ? "OUT" : "IN",
      sourceCategory: "PO",
      typeLabel: isOut ? "PO ยกเลิกใบรับ" : "PO รับเข้า",
      referenceLabel: refParts.length > 0 ? refParts.join(" · ") : null,
      referenceHref: row.poId ? `/admin/purchase-orders/${row.poId}` : "/admin/purchase-orders",
    };
  }

  if (row.type === "DEDUCT" || row.type === "RELEASE" || row.orderNo) {
    const isIn = row.type === "RELEASE" || row.deltaQty > 0;
    return {
      direction: isIn ? "IN" : "OUT",
      sourceCategory: "ORDER",
      typeLabel: isIn ? "Order คืนสต็อก" : "Order ตัดยอด",
      referenceLabel: row.orderNo,
      referenceHref: "/admin/orders",
    };
  }

  return direction === "IN"
    ? {
        direction: "IN",
        sourceCategory: "ADJUST_IN",
        typeLabel: "Adjust-IN เพิ่มยอด",
        referenceLabel: null,
        referenceHref: null,
      }
    : {
        direction: "OUT",
        sourceCategory: "ADJUST_OUT",
        typeLabel: "Adjust-OUT ตัดยอด",
        referenceLabel: null,
        referenceHref: null,
      };
}

export function buildStockMovementLedger(
  currentStock: number,
  rowsDesc: readonly RawStockMovementRow[]
): { rows: EnrichedStockMovementRow[]; summary: StockMovementSummary } {
  let runningBalance = currentStock;
  let totalIn = 0;
  let totalOut = 0;
  let poIn = 0;
  let adjustIn = 0;
  let orderOut = 0;
  let adjustOut = 0;

  const rows: EnrichedStockMovementRow[] = rowsDesc.map((row) => {
    const balanceAfter = runningBalance;
    runningBalance -= row.deltaQty;

    const classified = classifyStockMovement(row);
    const inQty = row.deltaQty > 0 ? row.deltaQty : 0;
    const outQty = row.deltaQty < 0 ? Math.abs(row.deltaQty) : 0;

    totalIn += inQty;
    totalOut += outQty;
    if (classified.sourceCategory === "PO" && inQty > 0) poIn += inQty;
    if (classified.sourceCategory === "ADJUST_IN" && inQty > 0) adjustIn += inQty;
    if (classified.sourceCategory === "ORDER" && outQty > 0) orderOut += outQty;
    if (classified.sourceCategory === "ADJUST_OUT" && outQty > 0) adjustOut += outQty;

    return {
      id: row.id,
      type: row.type,
      deltaQty: row.deltaQty,
      inQty,
      outQty,
      balanceAfter,
      reason: row.reason,
      orderNo: row.orderNo,
      purchaseOrderNo: row.purchaseOrderNo,
      goodsReceiptNo: row.goodsReceiptNo,
      actorName: row.actorName,
      createdAt: row.createdAt.toISOString(),
      ...classified,
    };
  });

  return {
    rows,
    summary: { currentStock, totalIn, totalOut, poIn, adjustIn, orderOut, adjustOut },
  };
}
