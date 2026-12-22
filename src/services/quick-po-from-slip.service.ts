import crypto from "node:crypto";
import { db } from "@/lib/db";
import { multiplyBaht, roundBaht } from "@/domain/money";
import { resolveVatRate } from "@/domain/quick-po";
import {
  matchParsedSlipToCatalogProducts,
  type QuickPoSlipCatalogMatchResult,
} from "@/domain/quick-po-slip-matcher";
import type { ParsedSupplierSlipData } from "@/domain/supplier-slip-types";
import type { CreateQuickPoFromSlipInput } from "@/schemas/quick-po-from-slip.schema";
import {
  parseSupplierSlipWithGemini,
  type ReceiptOcrStatus,
} from "./adapters/gemini-receipt.adapter";
import { generateNextPoNo, resolveValidatedPoProducts } from "./purchase-order-helpers";
import {
  mapPurchaseOrderDetail,
  PO_DETAIL_INCLUDE,
  type PurchaseOrderDetailDto,
} from "./purchase-order-mapper";
import type { PortalActor } from "./quick-po-supplier-portal.service";
import { saveUploadedImage } from "./upload.service";

export interface ParseSlipForNewQuickPoResponseDto {
  supplierSlipUrl: string;
  ocrStatus: ReceiptOcrStatus;
  ocrMessage: string;
  parsed: ParsedSupplierSlipData | null;
  matchResult: QuickPoSlipCatalogMatchResult | null;
}

function decodeBase64Image(dataUrl: string): Buffer {
  const commaIdx = dataUrl.indexOf(",");
  const raw = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Buffer.from(raw.trim(), "base64");
}

function generatePortalToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export async function parseSlipForNewQuickPo(
  imageBase64: string
): Promise<ParseSlipForNewQuickPoResponseDto> {
  const buffer = decodeBase64Image(imageBase64);
  const [saved, products] = await Promise.all([
    saveUploadedImage({ buffer, preset: "banner" }),
    db.product.findMany({
      select: { id: true, sku: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const ocr = await parseSupplierSlipWithGemini({
    imageBase64,
    poItemNames: products.map((p) => p.name),
    usageCtx: { channel: "ADMIN", referenceLabel: "NEW_QUICK_PO_SLIP" },
  });

  const matchResult = ocr.data
    ? matchParsedSlipToCatalogProducts(ocr.data, products)
    : null;

  return {
    supplierSlipUrl: saved.url,
    ocrStatus: ocr.status,
    ocrMessage: ocr.message,
    parsed: ocr.data,
    matchResult,
  };
}

export async function createQuickPoFromSlip(
  input: CreateQuickPoFromSlipInput,
  actor: PortalActor
): Promise<PurchaseOrderDetailDto> {
  return db.$transaction(async (tx) => {
    const productIds = input.items
      .map((item) => item.productId)
      .filter((id): id is string => Boolean(id));
    const productMap = productIds.length
      ? await resolveValidatedPoProducts(tx, productIds)
      : new Map<string, { id: string; sku: string; name: string }>();

    const poNo = await generateNextPoNo(tx);
    const vatRate = resolveVatRate(input.customerType);

    const preparedItems = input.items.map((item) => {
      const prod = item.productId ? productMap.get(item.productId) : undefined;
      const unitCostBaht = roundBaht(Math.max(0, item.unitCostBaht ?? 0));
      const lineTotalBaht = roundBaht(multiplyBaht(unitCostBaht, item.orderedQty));
      return {
        productId: prod?.id ?? null,
        skuSnapshot: prod?.sku ?? "CUSTOM",
        productNameSnapshot: prod?.name ?? item.customName.trim(),
        unitLabel: item.unitLabel,
        itemNote: item.itemNote,
        orderedQty: item.orderedQty,
        receivedQty: 0,
        unitCostBaht,
        lineTotalBaht,
        sellUnitPriceBaht: unitCostBaht,
        sellLineTotalBaht: lineTotalBaht,
      };
    });

    const itemsCostBaht = roundBaht(
      preparedItems.reduce((sum, row) => sum + row.lineTotalBaht, 0)
    );
    const totalCostBaht = roundBaht(
      Math.max(
        0,
        itemsCostBaht + input.supplierShippingBaht - input.supplierDiscountBaht
      )
    );

    const created = await tx.purchaseOrder.create({
      data: {
        poNo,
        poMode: "QUICK_QUOTE",
        supplierName: input.supplierName,
        status: "PRICE_SUBMITTED",
        expectedDate: input.expectedDate,
        note: input.note,
        totalCostBaht,
        supplierPricingToken: generatePortalToken(),
        supplierShippingBaht: input.supplierShippingBaht,
        supplierDiscountBaht: input.supplierDiscountBaht,
        supplierReceiptNo: input.supplierReceiptNo,
        supplierSlipUrl: input.supplierSlipUrl ?? null,
        supplierSubmittedByUserId: actor.userId,
        supplierSubmittedByName: actor.name,
        supplierSubmittedAt: new Date(),
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerType: input.customerType,
        taxCompanyName: input.customerType === "CORPORATE" ? input.taxCompanyName : "",
        taxId: input.customerType === "CORPORATE" ? input.taxId : "",
        taxAddress: input.customerType === "CORPORATE" ? input.taxAddress : "",
        vatRate,
        customerPaymentStatus: "NONE",
        createdById: actor.userId,
        items: { create: preparedItems },
      },
      include: PO_DETAIL_INCLUDE,
    });

    return mapPurchaseOrderDetail(created, true);
  });
}
