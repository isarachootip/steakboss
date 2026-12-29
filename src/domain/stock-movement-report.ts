import { classifyStockMovement } from "@/domain/stock-movement";
import type {
  ProductStockMovementSummaryRow,
  ProductStockSummaryInput,
  StockMovementReportRowInput,
  StockMovementReportSummary,
  StockMovementReportTotals,
  StockReportDateWindow,
  StockReportRange,
} from "./stock-movement-report-types";

export type * from "./stock-movement-report-types";

const DAY_MS = 86_400_000;

function parseBangkokDateBound(dateStr: string, bound: "start" | "end"): Date {
  const timeSuffix = bound === "start" ? "T00:00:00.000+07:00" : "T23:59:59.999+07:00";
  const parsed = new Date(`${dateStr}${timeSuffix}`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`รูปแบบวันที่ไม่ถูกต้อง: ${dateStr}`);
  }
  return parsed;
}

export function resolveStockReportDateWindow(
  params: { range: StockReportRange; from?: string | null; to?: string | null },
  now: Date = new Date()
): StockReportDateWindow {
  const cleanFrom = params.from?.trim() || null;
  const cleanTo = params.to?.trim() || null;

  if (params.range === "custom" || cleanFrom || cleanTo) {
    const fromDate = cleanFrom ? parseBangkokDateBound(cleanFrom, "start") : null;
    const toDate = cleanTo ? parseBangkokDateBound(cleanTo, "end") : null;
    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      throw new Error("วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด");
    }
    return { range: "custom", from: cleanFrom, to: cleanTo, fromDate, toDate };
  }

  if (params.range === "all") {
    return { range: "all", from: null, to: null, fromDate: null, toDate: null };
  }

  const days = params.range === "7d" ? 7 : params.range === "30d" ? 30 : 90;
  return {
    range: params.range,
    from: null,
    to: null,
    fromDate: new Date(now.getTime() - days * DAY_MS),
    toDate: null,
  };
}

interface ProductBucket {
  poIn: number;
  orderReturnIn: number;
  adjustIn: number;
  orderOut: number;
  poVoidOut: number;
  adjustOut: number;
  movementCount: number;
}

function emptyBucket(): ProductBucket {
  return {
    poIn: 0,
    orderReturnIn: 0,
    adjustIn: 0,
    orderOut: 0,
    poVoidOut: 0,
    adjustOut: 0,
    movementCount: 0,
  };
}

function sumReportTotals(rows: readonly ProductStockMovementSummaryRow[]): StockMovementReportTotals {
  const totals: StockMovementReportTotals = {
    productCount: 0,
    movedProductCount: 0,
    lowStockCount: 0,
    openingStock: 0,
    poIn: 0,
    orderReturnIn: 0,
    adjustIn: 0,
    totalAdjustInDisplay: 0,
    orderOut: 0,
    poVoidOut: 0,
    adjustOut: 0,
    totalAdjustOutDisplay: 0,
    totalIn: 0,
    totalOut: 0,
    netDelta: 0,
    closingStock: 0,
    movementCount: 0,
  };
  for (const r of rows) {
    totals.productCount += 1;
    if (r.movementCount > 0) totals.movedProductCount += 1;
    if (r.isLowStock) totals.lowStockCount += 1;
    totals.openingStock += r.openingStock;
    totals.poIn += r.poIn;
    totals.orderReturnIn += r.orderReturnIn;
    totals.adjustIn += r.adjustIn;
    totals.totalAdjustInDisplay += r.totalAdjustInDisplay;
    totals.orderOut += r.orderOut;
    totals.poVoidOut += r.poVoidOut;
    totals.adjustOut += r.adjustOut;
    totals.totalAdjustOutDisplay += r.totalAdjustOutDisplay;
    totals.totalIn += r.totalIn;
    totals.totalOut += r.totalOut;
    totals.netDelta += r.netDelta;
    totals.closingStock += r.closingStock;
    totals.movementCount += r.movementCount;
  }
  return totals;
}

export function buildStockMovementReportSummary(params: {
  products: readonly ProductStockSummaryInput[];
  inWindowMovements: readonly StockMovementReportRowInput[];
  afterWindowNetDeltaByProduct: ReadonlyMap<string, number>;
  onlyMoved?: boolean;
}): StockMovementReportSummary {
  const buckets = new Map<string, ProductBucket>();

  for (const m of params.inWindowMovements) {
    const bucket = buckets.get(m.productId) ?? emptyBucket();
    const classified = classifyStockMovement(m);
    const absQty = Math.abs(m.deltaQty);
    bucket.movementCount += 1;

    if (m.deltaQty > 0) {
      if (classified.sourceCategory === "PO") bucket.poIn += absQty;
      else if (classified.sourceCategory === "ORDER") bucket.orderReturnIn += absQty;
      else bucket.adjustIn += absQty;
    } else if (m.deltaQty < 0) {
      if (classified.sourceCategory === "ORDER") bucket.orderOut += absQty;
      else if (classified.sourceCategory === "PO") bucket.poVoidOut += absQty;
      else bucket.adjustOut += absQty;
    }
    buckets.set(m.productId, bucket);
  }

  const allRows: ProductStockMovementSummaryRow[] = params.products.map((p) => {
    const b = buckets.get(p.id) ?? emptyBucket();
    const totalAdjustInDisplay = b.adjustIn + b.orderReturnIn;
    const totalAdjustOutDisplay = b.adjustOut + b.poVoidOut;
    const totalIn = b.poIn + totalAdjustInDisplay;
    const totalOut = b.orderOut + totalAdjustOutDisplay;
    const netDelta = totalIn - totalOut;
    const closingStock = p.currentStock - (params.afterWindowNetDeltaByProduct.get(p.id) ?? 0);
    const openingStock = closingStock - netDelta;

    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      categoryId: p.categoryId,
      categoryName: p.categoryName,
      isActive: p.isActive,
      openingStock,
      poIn: b.poIn,
      orderReturnIn: b.orderReturnIn,
      adjustIn: b.adjustIn,
      totalAdjustInDisplay,
      orderOut: b.orderOut,
      poVoidOut: b.poVoidOut,
      adjustOut: b.adjustOut,
      totalAdjustOutDisplay,
      totalIn,
      totalOut,
      netDelta,
      closingStock,
      currentStock: p.currentStock,
      lowStockThreshold: p.lowStockThreshold,
      isLowStock: closingStock <= p.lowStockThreshold,
      movementCount: b.movementCount,
    };
  });

  const rows = params.onlyMoved ? allRows.filter((r) => r.movementCount > 0) : allRows;
  return { rows, totals: sumReportTotals(rows) };
}
