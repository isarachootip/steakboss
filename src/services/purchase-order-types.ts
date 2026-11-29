import type {
  GoodsReceiptStatus,
  PurchaseOrderStatus,
} from "@/domain/purchase-order";

export interface PurchaseOrderSourceOrderDto {
  id: string;
  orderNo: string;
  customerName: string;
  customerPhone: string;
  status: string;
}

export interface PurchaseOrderItemDto {
  id: string;
  productId: string;
  skuSnapshot: string;
  productNameSnapshot: string;
  orderedQty: number;
  receivedQty: number;
  remainingQty: number;
  unitCostBaht?: number;
  lineTotalBaht?: number;
  currentStockQty?: number;
}

export interface GoodsReceiptItemDto {
  id: string;
  purchaseOrderItemId: string;
  productId: string;
  skuSnapshot: string;
  receivedQty: number;
  unitCostBaht?: number;
}

export interface GoodsReceiptDto {
  id: string;
  receiptNo: string;
  deliveryNoteNo: string;
  note: string;
  status: GoodsReceiptStatus;
  receivedById: string;
  voidedById: string | null;
  voidReason: string | null;
  voidedAt: string | null;
  receivedAt: string;
  items: GoodsReceiptItemDto[];
}

export interface PurchaseOrderSummaryDto {
  id: string;
  poNo: string;
  supplierName: string;
  status: PurchaseOrderStatus;
  expectedDate: string;
  note: string;
  totalCostBaht?: number;
  totalOrderedQty: number;
  totalReceivedQty: number;
  lineCount: number;
  receiptCount: number;
  skuList: string[];
  createdById: string;
  approvedById: string | null;
  approvedAt: string | null;
  sourceOrder: PurchaseOrderSourceOrderDto | null;
  closedAt: string | null;
  createdAt: string;
}

export interface PurchaseOrderDetailDto extends PurchaseOrderSummaryDto {
  items: PurchaseOrderItemDto[];
  receipts: GoodsReceiptDto[];
}
