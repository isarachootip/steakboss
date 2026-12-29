export type StockReportRange = "7d" | "30d" | "90d" | "all" | "custom";

export interface StockReportDateWindow {
  range: StockReportRange;
  from: string | null;
  to: string | null;
  fromDate: Date | null;
  toDate: Date | null;
}

export interface ProductStockSummaryInput {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  currentStock: number;
  lowStockThreshold: number;
  isActive: boolean;
}

export interface StockMovementReportRowInput {
  productId: string;
  deltaQty: number;
  type: string;
  purchaseOrderNo: string | null;
  goodsReceiptNo: string | null;
  orderNo: string | null;
}

export interface ProductStockMovementSummaryRow {
  productId: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  isActive: boolean;
  openingStock: number;
  poIn: number;
  orderReturnIn: number;
  adjustIn: number;
  totalAdjustInDisplay: number;
  orderOut: number;
  poVoidOut: number;
  adjustOut: number;
  totalAdjustOutDisplay: number;
  totalIn: number;
  totalOut: number;
  netDelta: number;
  closingStock: number;
  currentStock: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  movementCount: number;
}

export interface StockMovementReportTotals {
  productCount: number;
  movedProductCount: number;
  lowStockCount: number;
  openingStock: number;
  poIn: number;
  orderReturnIn: number;
  adjustIn: number;
  totalAdjustInDisplay: number;
  orderOut: number;
  poVoidOut: number;
  adjustOut: number;
  totalAdjustOutDisplay: number;
  totalIn: number;
  totalOut: number;
  netDelta: number;
  closingStock: number;
  movementCount: number;
}

export interface StockMovementReportSummary {
  rows: ProductStockMovementSummaryRow[];
  totals: StockMovementReportTotals;
}
