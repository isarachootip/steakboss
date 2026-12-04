import { db } from "@/lib/db";
import { multiplyBaht, roundBaht } from "@/domain/money";
import { canSupplierSubmitPrice } from "@/domain/quick-po";
import {
  matchParsedSlipToPoItems,
  type ParsedSupplierSlipData,
  type SupplierSlipMatchResult,
} from "@/domain/supplier-slip-matcher";
import type { ImportSupplierSlipInput } from "@/schemas/supplier-slip-import.schema";
import {
  parseSupplierSlipWithGemini,
  type ReceiptOcrStatus,
} from "./adapters/gemini-receipt.adapter";
import {
  mapPurchaseOrderDetail,
  PO_DETAIL_INCLUDE,
  type PurchaseOrderDetailDto,
} from "./purchase-order-mapper";
import type { PortalActor } from "./quick-po-supplier-portal.service";
import { saveUploadedImage } from "./upload.service";

export interface ParseSupplierSlipResponseDto {
  supplierSlipUrl: string;
  ocrStatus: ReceiptOcrStatus;
  ocrMessage: string;
  parsed: ParsedSupplierSlipData | null;
  matchResult: SupplierSlipMatchResult | null;
}

function decodeBase64Image(dataUrl: string): Buffer {
  const commaIdx = dataUrl.indexOf(",");
  const raw = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Buffer.from(raw.trim(), "base64");
}

export async function parseSupplierSlipForPo(
  poId: string,
  imageBase64: string
): Promise<ParseSupplierSlipResponseDto> {
  const po = await db.purchaseOrder.findUnique({
    where: { id: poId },
    include: { items: { orderBy: { skuSnapshot: "asc" } } },
  });
  if (!po) throw new Error("ไม่พบใบสั่งซื้อนี้");
  if (po.poMode !== "QUICK_QUOTE") {
    throw new Error("นำเข้าสลิป Order ได้เฉพาะใบ Quick PO เท่านั้น");
  }
  if (!canSupplierSubmitPrice(po.status, po.supplierPricingLockedAt)) {
    throw new Error("ใบสั่งซื้อนี้ได้รับการอนุมัติและล็อกราคาแล้ว ไม่สามารถนำเข้าสลิปใหม่ได้");
  }

  const buffer = decodeBase64Image(imageBase64);
  const saved = await saveUploadedImage({ buffer, preset: "banner" });

  const ocr = await parseSupplierSlipWithGemini({
    imageBase64,
    poItemNames: po.items.map((item) => item.productNameSnapshot),
    usageCtx: { channel: "ADMIN", customerName: po.supplierName, referenceLabel: po.poNo },
  });

  const matchResult = ocr.data
    ? matchParsedSlipToPoItems(
        ocr.data,
        po.items.map((item) => ({
          id: item.id,
          productNameSnapshot: item.productNameSnapshot,
          orderedQty: item.orderedQty,
          unitLabel: item.unitLabel,
        }))
      )
    : null;

  return {
    supplierSlipUrl: saved.url,
    ocrStatus: ocr.status,
    ocrMessage: ocr.message,
    parsed: ocr.data,
    matchResult,
  };
}

export async function importSupplierSlipPricingForPo(
  poId: string,
  input: ImportSupplierSlipInput,
  actor: PortalActor
): Promise<PurchaseOrderDetailDto> {
  return db.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: poId },
      include: { items: true },
    });
    if (!po) throw new Error("ไม่พบใบสั่งซื้อนี้");
    if (po.poMode !== "QUICK_QUOTE") {
      throw new Error("นำเข้าสลิป Order ได้เฉพาะใบ Quick PO เท่านั้น");
    }
    if (!canSupplierSubmitPrice(po.status, po.supplierPricingLockedAt)) {
      throw new Error("ใบสั่งซื้อนี้ได้รับการอนุมัติและล็อกราคาแล้ว ไม่สามารถแก้ไขราคาได้");
    }

    const itemById = new Map(po.items.map((it) => [it.id, it]));
    const costByItemId = new Map<string, number>();
    for (const item of po.items) {
      costByItemId.set(item.id, roundBaht(multiplyBaht(item.unitCostBaht, item.orderedQty)));
    }

    for (const row of input.updatedItems) {
      const target = itemById.get(row.itemId);
      if (!target) {
        throw new Error("พบรายการสินค้าที่ไม่ได้อยู่ในใบสั่งซื้อนี้");
      }
      const lineTotal = roundBaht(multiplyBaht(row.unitCostBaht, row.orderedQty));
      const nextSellUnit =
        target.sellUnitPriceBaht > 0 ? target.sellUnitPriceBaht : row.unitCostBaht;
      await tx.purchaseOrderItem.update({
        where: { id: target.id },
        data: {
          orderedQty: row.orderedQty,
          unitCostBaht: row.unitCostBaht,
          lineTotalBaht: lineTotal,
          sellUnitPriceBaht: nextSellUnit,
          sellLineTotalBaht: roundBaht(multiplyBaht(nextSellUnit, row.orderedQty)),
        },
      });
      costByItemId.set(target.id, lineTotal);
    }

    let addedCostBaht = 0;
    for (const added of input.addedItems) {
      const lineTotal = roundBaht(multiplyBaht(added.unitCostBaht, added.orderedQty));
      await tx.purchaseOrderItem.create({
        data: {
          purchaseOrderId: po.id,
          productId: null,
          skuSnapshot: "CUSTOM",
          productNameSnapshot: added.productName,
          unitLabel: added.unitLabel,
          itemNote: added.itemNote,
          orderedQty: added.orderedQty,
          receivedQty: 0,
          unitCostBaht: added.unitCostBaht,
          lineTotalBaht: lineTotal,
          sellUnitPriceBaht: added.unitCostBaht,
          sellLineTotalBaht: lineTotal,
        },
      });
      addedCostBaht = roundBaht(addedCostBaht + lineTotal);
    }

    let existingItemsCost = 0;
    for (const val of costByItemId.values()) {
      existingItemsCost = roundBaht(existingItemsCost + val);
    }

    const totalCostBaht = roundBaht(
      Math.max(
        0,
        existingItemsCost +
          addedCostBaht +
          input.supplierShippingBaht -
          input.supplierDiscountBaht
      )
    );

    const updated = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: "PRICE_SUBMITTED",
        supplierShippingBaht: input.supplierShippingBaht,
        supplierDiscountBaht: input.supplierDiscountBaht,
        supplierReceiptNo: input.supplierReceiptNo,
        ...(input.supplierSlipUrl !== undefined
          ? { supplierSlipUrl: input.supplierSlipUrl }
          : {}),
        totalCostBaht,
        supplierSubmittedByUserId: actor.userId,
        supplierSubmittedByName: actor.name,
        supplierSubmittedAt: new Date(),
        ...(input.note !== undefined ? { note: input.note } : {}),
      },
      include: PO_DETAIL_INCLUDE,
    });

    return mapPurchaseOrderDetail(updated, true);
  });
}
