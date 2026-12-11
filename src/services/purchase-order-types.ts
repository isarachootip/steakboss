import type {
  GoodsReceiptStatus,
  PurchaseOrderStatus,
} from "@/domain/purchase-order";
import type {
  CustomerPaymentStatus,
  CustomerType,
  PoMode,
} from "@/domain/quick-po";

export interface PurchaseOrderSourceOrderItemDto {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceBaht: number;
  lineTotalBaht: number;
}

export interface PurchaseOrderSourceOrderDto {
  id: string;
  orderNo: string;
  customerName: string;
  customerPhone: string;
  status: string;
  subtotalBaht?: number;
  discountBaht?: number;
  shippingBaht?: number;
  codFeeBaht?: number;
  totalBaht?: number;
  items?: PurchaseOrderSourceOrderItemDto[];
}

export interface PurchaseOrderItemDto {
  id: string;
  productId: string | null;
  skuSnapshot: string;
  productNameSnapshot: string;
  unitLabel: string;
  itemNote: string;
  orderedQty: number;
  receivedQty: number;
  remainingQty: number;
  unitCostBaht?: number;
  lineTotalBaht?: number;
  sellUnitPriceBaht?: number;
  sellLineTotalBaht?: number;
  currentStockQty?: number | null;
}

export interface GoodsReceiptItemDto {
  id: string;
  purchaseOrderItemId: string;
  productId: string | null;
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
  poMode: PoMode;
  supplierName: string;
  status: PurchaseOrderStatus;
  expectedDate: string;
  note: string;
  totalCostBaht?: number;
  supplierShippingBaht?: number;
  supplierDiscountBaht?: number;
  supplierSlipUrl?: string | null;
  supplierReceiptNo?: string;
  customerName: string;
  customerPhone: string;
  customerType: CustomerType;
  vatRate: number;
  vatAmountBaht: number;
  customerTotalBaht: number;
  customerPaymentStatus: CustomerPaymentStatus;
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
  supplierPricingToken: string | null;
  supplierPricingLockedAt: string | null;
  supplierSubmittedByName: string | null;
  supplierSubmittedAt: string | null;
  taxCompanyName: string;
  taxId: string;
  taxAddress: string;
  customerSubtotalBaht: number;
  customerShippingBaht: number;
  customerDiscountBaht: number;
  customerPaymentToken: string | null;
  customerSlipUrl: string | null;
  customerSlipProvider: string | null;
  customerSlipRejectReason: string | null;
  customerPaidByName: string | null;
  customerPaidAt: string | null;
  items: PurchaseOrderItemDto[];
  receipts: GoodsReceiptDto[];
}
