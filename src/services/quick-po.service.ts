import crypto from "node:crypto";
import { db } from "@/lib/db";
import { multiplyBaht, roundBaht } from "@/domain/money";
import {
  calculateQuickPoCustomerTotals,
  canAdminApproveQuickPoPrice,
  canAdminReviewPoSlip,
  resolveVatRate,
} from "@/domain/quick-po";
import type {
  AdminApprovePricingInput,
  AdminReviewPoSlipInput,
  CreateQuickPoInput,
} from "@/schemas/quick-po.schema";
import { generateNextPoNo, resolveValidatedPoProducts } from "./purchase-order-helpers";
import {
  mapPurchaseOrderDetail,
  PO_DETAIL_INCLUDE,
  type PurchaseOrderDetailDto,
} from "./purchase-order-mapper";

function generatePortalToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export async function createQuickPurchaseOrder(
  input: CreateQuickPoInput,
  actorId: string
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
      return {
        productId: prod?.id ?? null,
        skuSnapshot: prod?.sku ?? "CUSTOM",
        productNameSnapshot: prod?.name ?? item.customName.trim(),
        unitLabel: item.unitLabel,
        itemNote: item.itemNote,
        orderedQty: item.orderedQty,
        receivedQty: 0,
        unitCostBaht,
        lineTotalBaht: roundBaht(multiplyBaht(unitCostBaht, item.orderedQty)),
        sellUnitPriceBaht: 0,
        sellLineTotalBaht: 0,
      };
    });
    const totalCostBaht = roundBaht(
      preparedItems.reduce((sum, row) => sum + row.lineTotalBaht, 0)
    );

    const created = await tx.purchaseOrder.create({
      data: {
        poNo,
        poMode: "QUICK_QUOTE",
        supplierName: input.supplierName,
        status: "WAITING_SUPPLIER_PRICE",
        expectedDate: input.expectedDate,
        note: input.note,
        totalCostBaht,
        supplierPricingToken: generatePortalToken(),
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerType: input.customerType,
        taxCompanyName: input.customerType === "CORPORATE" ? input.taxCompanyName : "",
        taxId: input.customerType === "CORPORATE" ? input.taxId : "",
        taxAddress: input.customerType === "CORPORATE" ? input.taxAddress : "",
        vatRate,
        customerPaymentStatus: "NONE",
        createdById: actorId,
        items: { create: preparedItems },
      },
      include: PO_DETAIL_INCLUDE,
    });

    return mapPurchaseOrderDetail(created, true);
  });
}

export async function approveQuickPoPricing(
  poId: string,
  input: AdminApprovePricingInput,
  actorId: string
): Promise<PurchaseOrderDetailDto> {
  return db.$transaction(async (tx) => {
    const existing = await tx.purchaseOrder.findUnique({
      where: { id: poId },
      include: { items: true },
    });
    if (!existing) throw new Error("ไม่พบใบสั่งซื้อนี้");
    if (existing.poMode !== "QUICK_QUOTE") throw new Error("ใบสั่งซื้อนี้ไม่ใช่โหมด Quick PO");
    if (!canAdminApproveQuickPoPrice(existing.status)) {
      throw new Error("อนุมัติราคาได้เฉพาะใบที่ทาง SteakBoss ส่งราคามาแล้วเท่านั้น");
    }

    const priceByItemId = new Map(input.items.map((row) => [row.itemId, row.sellUnitPriceBaht]));

    const calcLines = existing.items.map((item) => {
      const sellUnitPriceBaht = priceByItemId.get(item.id) ?? item.unitCostBaht;
      return {
        id: item.id,
        orderedQty: item.orderedQty,
        unitCostBaht: item.unitCostBaht,
        sellUnitPriceBaht,
      };
    });

    const totals = calculateQuickPoCustomerTotals({
      items: calcLines,
      customerType: input.customerType,
      customerShippingBaht: input.customerShippingBaht,
      customerDiscountBaht: input.customerDiscountBaht,
      supplierShippingBaht: existing.supplierShippingBaht,
      supplierDiscountBaht: existing.supplierDiscountBaht ?? 0,
    });

    for (let idx = 0; idx < calcLines.length; idx += 1) {
      const line = calcLines[idx]!;
      await tx.purchaseOrderItem.update({
        where: { id: line.id },
        data: {
          sellUnitPriceBaht: line.sellUnitPriceBaht,
          sellLineTotalBaht: totals.sellLineTotals[idx] ?? 0,
        },
      });
    }

    const now = new Date();
    const updated = await tx.purchaseOrder.update({
      where: { id: poId },
      data: {
        status: "WAITING_CUSTOMER_PAYMENT",
        supplierPricingLockedAt: now,
        approvedById: actorId,
        approvedAt: now,
        customerType: input.customerType,
        taxCompanyName: input.customerType === "CORPORATE" ? input.taxCompanyName : "",
        taxId: input.customerType === "CORPORATE" ? input.taxId : "",
        taxAddress: input.customerType === "CORPORATE" ? input.taxAddress : "",
        vatRate: totals.vatRate,
        customerSubtotalBaht: totals.customerSubtotalBaht,
        customerShippingBaht: totals.customerShippingBaht,
        customerDiscountBaht: totals.customerDiscountBaht,
        vatAmountBaht: totals.vatAmountBaht,
        customerTotalBaht: totals.customerTotalBaht,
        customerPaymentToken: existing.customerPaymentToken ?? generatePortalToken(),
        customerPaymentStatus: "PENDING",
      },
      include: PO_DETAIL_INCLUDE,
    });

    return mapPurchaseOrderDetail(updated, true);
  });
}

export async function reviewQuickPoCustomerSlip(
  poId: string,
  input: AdminReviewPoSlipInput,
  adminId: string
): Promise<PurchaseOrderDetailDto> {
  return db.$transaction(async (tx) => {
    const existing = await tx.purchaseOrder.findUnique({ where: { id: poId } });
    if (!existing) throw new Error("ไม่พบใบสั่งซื้อนี้");
    if (!canAdminReviewPoSlip(existing.status, existing.customerPaymentStatus, Boolean(existing.customerSlipUrl))) {
      throw new Error("ไม่มีสลิปที่รอการตรวจสอบสำหรับใบสั่งซื้อนี้");
    }

    const now = new Date();
    const isApprove = input.decision === "APPROVE";
    const updated = await tx.purchaseOrder.update({
      where: { id: poId },
      data: isApprove
        ? {
            status: "OPEN",
            customerPaymentStatus: "VERIFIED",
            customerSlipRejectReason: null,
            customerPaidAt: existing.customerPaidAt ?? now,
            approvedById: existing.approvedById ?? adminId,
          }
        : {
            customerPaymentStatus: "REJECTED",
            customerSlipRejectReason:
              input.rejectReason?.trim() || "สลิปไม่ถูกต้อง กรุณาแนบสลิปใหม่",
          },
      include: PO_DETAIL_INCLUDE,
    });

    return mapPurchaseOrderDetail(updated, true);
  });
}
