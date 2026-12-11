import type { Prisma } from "@prisma/client";
import type {
  GoodsReceiptStatus,
  PurchaseOrderStatus,
} from "@/domain/purchase-order";
import type {
  CustomerPaymentStatus,
  CustomerType,
  PoMode,
} from "@/domain/quick-po";
import type {
  PurchaseOrderDetailDto,
  PurchaseOrderSummaryDto,
} from "./purchase-order-types";

export type {
  GoodsReceiptDto,
  GoodsReceiptItemDto,
  PurchaseOrderDetailDto,
  PurchaseOrderItemDto,
  PurchaseOrderSourceOrderDto,
  PurchaseOrderSummaryDto,
} from "./purchase-order-types";

const SOURCE_ORDER_SELECT = {
  id: true,
  orderNo: true,
  customerName: true,
  customerPhone: true,
  status: true,
} satisfies Prisma.OrderSelect;

const SOURCE_ORDER_DETAIL_SELECT = {
  ...SOURCE_ORDER_SELECT,
  subtotalBaht: true,
  discountBaht: true,
  shippingBaht: true,
  codFeeBaht: true,
  totalBaht: true,
  items: {
    orderBy: { id: "asc" as const },
    select: {
      id: true,
      productId: true,
      productName: true,
      quantity: true,
      unitPriceBaht: true,
      lineTotalBaht: true,
    },
  },
} satisfies Prisma.OrderSelect;

export const PO_LIST_INCLUDE = {
  sourceOrder: { select: SOURCE_ORDER_SELECT },
  items: {
    orderBy: { skuSnapshot: "asc" as const },
  },
  _count: {
    select: { receipts: true },
  },
} satisfies Prisma.PurchaseOrderInclude;

export const PO_DETAIL_INCLUDE = {
  sourceOrder: { select: SOURCE_ORDER_DETAIL_SELECT },
  items: {
    orderBy: { skuSnapshot: "asc" as const },
    include: {
      product: {
        select: {
          id: true,
          sku: true,
          name: true,
          stockQty: true,
          weightGrams: true,
          packSize: true,
        },
      },
    },
  },
  receipts: {
    orderBy: { receivedAt: "desc" as const },
    include: {
      items: {
        orderBy: { skuSnapshot: "asc" as const },
      },
    },
  },
} satisfies Prisma.PurchaseOrderInclude;

export type PoListRow = Prisma.PurchaseOrderGetPayload<{
  include: typeof PO_LIST_INCLUDE;
}>;

export type PoDetailRow = Prisma.PurchaseOrderGetPayload<{
  include: typeof PO_DETAIL_INCLUDE;
}>;

function mapSummaryBase(
  row: Pick<
    PoListRow,
    | "id"
    | "poNo"
    | "poMode"
    | "supplierName"
    | "status"
    | "expectedDate"
    | "note"
    | "totalCostBaht"
    | "supplierShippingBaht"
    | "supplierDiscountBaht"
    | "supplierSlipUrl"
    | "supplierReceiptNo"
    | "customerName"
    | "customerPhone"
    | "customerType"
    | "vatRate"
    | "vatAmountBaht"
    | "customerTotalBaht"
    | "customerPaymentStatus"
    | "items"
    | "createdById"
    | "approvedById"
    | "approvedAt"
    | "sourceOrder"
    | "closedAt"
    | "createdAt"
  >,
  receiptCount: number,
  includeCost: boolean
): PurchaseOrderSummaryDto {
  const totalOrderedQty = row.items.reduce((s, i) => s + i.orderedQty, 0);
  const totalReceivedQty = row.items.reduce((s, i) => s + i.receivedQty, 0);
  return {
    id: row.id,
    poNo: row.poNo,
    poMode: row.poMode as PoMode,
    supplierName: row.supplierName,
    status: row.status as PurchaseOrderStatus,
    expectedDate: row.expectedDate.toISOString(),
    note: row.note,
    ...(includeCost
      ? {
          totalCostBaht: row.totalCostBaht,
          supplierShippingBaht: row.supplierShippingBaht,
          supplierDiscountBaht: row.supplierDiscountBaht ?? 0,
          supplierSlipUrl: row.supplierSlipUrl ?? null,
          supplierReceiptNo: row.supplierReceiptNo ?? "",
        }
      : {}),
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    customerType: row.customerType as CustomerType,
    vatRate: row.vatRate,
    vatAmountBaht: row.vatAmountBaht,
    customerTotalBaht: row.customerTotalBaht,
    customerPaymentStatus: row.customerPaymentStatus as CustomerPaymentStatus,
    totalOrderedQty,
    totalReceivedQty,
    lineCount: row.items.length,
    receiptCount,
    skuList: row.items.map((i) => i.skuSnapshot),
    createdById: row.createdById,
    approvedById: row.approvedById,
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
    sourceOrder: row.sourceOrder,
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapPurchaseOrderSummary(
  row: PoListRow,
  includeCost: boolean
): PurchaseOrderSummaryDto {
  return mapSummaryBase(row, row._count.receipts, includeCost);
}

export function mapPurchaseOrderDetail(
  row: PoDetailRow,
  includeCost: boolean
): PurchaseOrderDetailDto {
  return {
    ...mapSummaryBase(row, row.receipts.length, includeCost),
    supplierPricingToken: row.supplierPricingToken,
    supplierPricingLockedAt: row.supplierPricingLockedAt
      ? row.supplierPricingLockedAt.toISOString()
      : null,
    supplierSubmittedByName: row.supplierSubmittedByName,
    supplierSubmittedAt: row.supplierSubmittedAt
      ? row.supplierSubmittedAt.toISOString()
      : null,
    taxCompanyName: row.taxCompanyName,
    taxId: row.taxId,
    taxAddress: row.taxAddress,
    customerSubtotalBaht: row.customerSubtotalBaht,
    customerShippingBaht: row.customerShippingBaht,
    customerDiscountBaht: row.customerDiscountBaht,
    customerPaymentToken: row.customerPaymentToken,
    customerSlipUrl: row.customerSlipUrl,
    customerSlipProvider: row.customerSlipProvider,
    customerSlipRejectReason: row.customerSlipRejectReason,
    customerPaidByName: row.customerPaidByName,
    customerPaidAt: row.customerPaidAt ? row.customerPaidAt.toISOString() : null,
    items: row.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      skuSnapshot: item.skuSnapshot,
      productNameSnapshot: item.productNameSnapshot,
      unitLabel: item.unitLabel,
      itemNote: item.itemNote,
      orderedQty: item.orderedQty,
      receivedQty: item.receivedQty,
      remainingQty: Math.max(0, item.orderedQty - item.receivedQty),
      currentStockQty: item.product?.stockQty ?? null,
      ...(includeCost
        ? {
            unitCostBaht: item.unitCostBaht,
            lineTotalBaht: item.lineTotalBaht,
            sellUnitPriceBaht: item.sellUnitPriceBaht,
            sellLineTotalBaht: item.sellLineTotalBaht,
          }
        : {}),
    })),
    receipts: row.receipts.map((rec) => ({
      id: rec.id,
      receiptNo: rec.receiptNo,
      deliveryNoteNo: rec.deliveryNoteNo,
      note: rec.note,
      status: rec.status as GoodsReceiptStatus,
      receivedById: rec.receivedById,
      voidedById: rec.voidedById,
      voidReason: rec.voidReason,
      voidedAt: rec.voidedAt ? rec.voidedAt.toISOString() : null,
      receivedAt: rec.receivedAt.toISOString(),
      items: rec.items.map((ri) => ({
        id: ri.id,
        purchaseOrderItemId: ri.purchaseOrderItemId,
        productId: ri.productId,
        skuSnapshot: ri.skuSnapshot,
        receivedQty: ri.receivedQty,
        ...(includeCost ? { unitCostBaht: ri.unitCostBaht } : {}),
      })),
    })),
  };
}
