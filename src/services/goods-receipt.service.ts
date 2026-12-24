import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  canReceivePurchaseOrder,
  extractNextSequence,
  formatGoodsReceiptNo,
  getYearMonthStamp,
  resolvePurchaseOrderStatus,
  validateReceiptLines,
} from "@/domain/purchase-order";
import { resolveStockDeltaPieces } from "@/domain/quick-po";
import type { CreateGoodsReceiptInput } from "@/schemas/purchase-order.schema";
import {
  mapPurchaseOrderDetail,
  PO_DETAIL_INCLUDE,
  type PurchaseOrderDetailDto,
} from "./purchase-order-mapper";
import { notifyStaffIfAutoPoOrderReady } from "./order-notify.service";

export { voidGoodsReceipt } from "./goods-receipt-void.service";

async function generateNextGrnNo(tx: Prisma.TransactionClient): Promise<string> {
  const ym = getYearMonthStamp();
  const prefix = `GRN-${ym}-`;
  const latest = await tx.goodsReceipt.findFirst({
    where: { receiptNo: { startsWith: prefix } },
    orderBy: { receiptNo: "desc" },
    select: { receiptNo: true },
  });
  const seq = extractNextSequence(latest?.receiptNo, prefix);
  return formatGoodsReceiptNo(ym, seq);
}

export interface ReceivePurchaseOrderTxResult {
  detail: PurchaseOrderDetailDto;
  receiptNo: string;
  poNo: string;
  hasSourceOrder: boolean;
}

export async function receivePurchaseOrderInTx(
  tx: Prisma.TransactionClient,
  params: {
    purchaseOrderId: string;
    input: CreateGoodsReceiptInput;
    actorId: string;
    includeCost: boolean;
  }
): Promise<ReceivePurchaseOrderTxResult> {
  const po = await tx.purchaseOrder.findUnique({
    where: { id: params.purchaseOrderId },
    include: {
      items: {
        include: { product: { select: { packSize: true } } },
      },
    },
  });
  if (!po) throw new Error("ไม่พบใบสั่งซื้อนี้");
  if (!canReceivePurchaseOrder(po.status)) {
    throw new Error("ใบสั่งซื้อนี้ปิดรับสินค้าแล้ว ไม่สามารถบันทึกรับเพิ่มได้");
  }

  const check = validateReceiptLines(po.items, params.input.items);
  if (!check.ok) throw new Error(check.error);

  const receiptNo = await generateNextGrnNo(tx);
  const poItemById = new Map(po.items.map((item) => [item.id, item]));

  await tx.goodsReceipt.create({
    data: {
      receiptNo,
      purchaseOrderId: po.id,
      deliveryNoteNo: params.input.deliveryNoteNo,
      note: params.input.note,
      status: "POSTED",
      receivedById: params.actorId,
      items: {
        create: params.input.items.map((req) => {
          const poItem = poItemById.get(req.purchaseOrderItemId)!;
          return {
            purchaseOrderItemId: poItem.id,
            productId: poItem.productId,
            skuSnapshot: poItem.skuSnapshot,
            receivedQty: req.receivedQty,
            unitCostBaht: poItem.unitCostBaht,
          };
        }),
      },
    },
  });

  const reasonText = [
    `รับสินค้าตาม ${po.poNo} (${receiptNo})`,
    params.input.deliveryNoteNo ? `DO: ${params.input.deliveryNoteNo}` : "",
    params.input.note,
  ]
    .filter(Boolean)
    .join(" · ");

  const nextProgress = new Map(
    po.items.map((item) => [
      item.id,
      { orderedQty: item.orderedQty, receivedQty: item.receivedQty },
    ])
  );

  for (const req of params.input.items) {
    const poItem = poItemById.get(req.purchaseOrderItemId)!;
    const newReceivedQty = poItem.receivedQty + req.receivedQty;
    nextProgress.set(poItem.id, {
      orderedQty: poItem.orderedQty,
      receivedQty: newReceivedQty,
    });

    await tx.purchaseOrderItem.update({
      where: { id: poItem.id },
      data: { receivedQty: newReceivedQty },
    });
    if (poItem.productId) {
      const packSize = poItem.product?.packSize ?? 1;
      const stockDelta = resolveStockDeltaPieces(
        req.receivedQty,
        poItem.unitLabel,
        packSize
      );
      const unitDetail =
        stockDelta !== req.receivedQty
          ? ` · รับ ${req.receivedQty} แพ็ค (×${packSize} = ${stockDelta} ชิ้น)`
          : "";
      await tx.product.update({
        where: { id: poItem.productId },
        data: {
          stockQty: { increment: stockDelta },
          ...(poItem.unitCostBaht > 0 ? { costBaht: poItem.unitCostBaht } : {}),
        },
      });
      if (po.dcId) {
        await tx.dcProductStock.upsert({
          where: { dcId_productId: { dcId: po.dcId, productId: poItem.productId } },
          update: { stockQty: { increment: stockDelta } },
          create: { dcId: po.dcId, productId: poItem.productId, stockQty: stockDelta },
        });
      }
      await tx.stockMovement.create({
        data: {
          productId: poItem.productId,
          dcId: po.dcId ?? null,
          deltaQty: stockDelta,
          type: "RESTOCK",
          reason: `${reasonText}${unitDetail}`,
          purchaseOrderNo: po.poNo,
          goodsReceiptNo: receiptNo,
          actorId: params.actorId,
        },
      });
    }
  }

  const nextStatus = resolvePurchaseOrderStatus(Array.from(nextProgress.values()));
  const updated = await tx.purchaseOrder.update({
    where: { id: po.id },
    data: {
      status: nextStatus,
      closedAt: nextStatus === "RECEIVED" ? new Date() : null,
    },
    include: PO_DETAIL_INCLUDE,
  });
  return {
    detail: mapPurchaseOrderDetail(updated, params.includeCost),
    receiptNo,
    poNo: po.poNo,
    hasSourceOrder: Boolean(updated.sourceOrder),
  };
}

export async function receivePurchaseOrder(params: {
  purchaseOrderId: string;
  input: CreateGoodsReceiptInput;
  actorId: string;
  includeCost: boolean;
}): Promise<PurchaseOrderDetailDto> {
  const { detail, receiptNo, poNo, hasSourceOrder } = await db.$transaction((tx) =>
    receivePurchaseOrderInTx(tx, params)
  );

  if (hasSourceOrder) {
    await notifyStaffIfAutoPoOrderReady({
      purchaseOrderId: params.purchaseOrderId,
      poNo,
      receiptNo,
    }).catch(() => {});
  }
  return detail;
}
