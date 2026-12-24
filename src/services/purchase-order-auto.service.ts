import type { Prisma } from "@prisma/client";
import type { SkuShortage } from "@/domain/inventory";
import {
  buildAutoPoNote,
  calculatePoTotals,
  computeDefaultAutoPoExpectedDate,
  DEFAULT_AUTO_PO_SUPPLIER,
} from "@/domain/purchase-order";
import {
  buildPoItemsCreateData,
  generateNextPoNo,
} from "./purchase-order-helpers";
import {
  getOrEnsureDefaultDc,
  getOrEnsureDefaultFactory,
} from "./dc-defaults.service";

export async function createAutoPurchaseOrderInTx(
  tx: Prisma.TransactionClient,
  params: {
    orderId: string;
    orderNo: string;
    customerName: string;
    customerPhone: string;
    actorId?: string | null;
    dcId?: string | null;
    factoryId?: string | null;
    shortages: readonly SkuShortage[];
    initialStatus?: "PENDING_APPROVAL" | "OPEN";
  }
): Promise<{ id: string; poNo: string }> {
  const productIds = params.shortages.map((s) => s.productId);
  const products = await tx.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, sku: true, name: true, costBaht: true },
  });
  const prodMap = new Map(products.map((p) => [p.id, p]));

  const poItems = params.shortages.map((s) => {
    const prod = prodMap.get(s.productId);
    if (!prod) throw new Error(`ไม่พบสินค้าสำหรับสร้างใบสั่งซื้อ (${s.productId})`);
    return {
      productId: prod.id,
      orderedQty: s.shortageQty,
      unitCostBaht: Math.max(0, prod.costBaht),
    };
  });

  const status = params.initialStatus ?? "PENDING_APPROVAL";
  const now = new Date();
  const poNo = await generateNextPoNo(tx);
  const { lineTotals, totalCostBaht } = calculatePoTotals(poItems);
  const baseNote = buildAutoPoNote(params.orderNo, params.customerName, params.customerPhone);
  const note = status === "OPEN" ? `${baseNote} (ชำระเงินแล้ว)` : baseNote;

  const sourceOrder = params.dcId
    ? null
    : await tx.order.findUnique({ where: { id: params.orderId }, select: { dcId: true } });
  const resolvedDcId =
    params.dcId ?? sourceOrder?.dcId ?? (await getOrEnsureDefaultDc(tx)).id;
  const defaultFactory = params.factoryId ? null : await getOrEnsureDefaultFactory(tx);

  return tx.purchaseOrder.create({
    data: {
      poNo,
      dcId: resolvedDcId,
      factoryId: params.factoryId ?? defaultFactory?.id ?? null,
      factoryStatus: "PENDING",
      supplierName: defaultFactory?.name || DEFAULT_AUTO_PO_SUPPLIER,
      status,
      expectedDate: computeDefaultAutoPoExpectedDate(),
      note,
      totalCostBaht,
      createdById: params.actorId || "SYSTEM",
      ...(status === "OPEN"
        ? { approvedById: params.actorId || "SYSTEM", approvedAt: now }
        : {}),
      sourceOrderId: params.orderId,
      items: { create: buildPoItemsCreateData(poItems, lineTotals, prodMap) },
    },
    select: { id: true, poNo: true },
  });
}

export async function ensurePostPaymentAutoPoInTx(
  tx: Prisma.TransactionClient,
  params: {
    orderId: string;
    orderNo: string;
    customerName: string;
    customerPhone: string;
    actorId?: string | null;
    shortages: readonly SkuShortage[];
  }
): Promise<{ id: string; poNo: string } | null> {
  if (params.shortages.length === 0) return null;
  const existing = await tx.purchaseOrder.findUnique({
    where: { sourceOrderId: params.orderId },
    select: { id: true, poNo: true },
  });
  if (existing) return null;

  return createAutoPurchaseOrderInTx(tx, {
    ...params,
    initialStatus: "OPEN",
  });
}

export async function syncAutoPoOnOrderCancelInTx(
  tx: Prisma.TransactionClient,
  orderId: string,
  orderNo: string,
  reason: string
): Promise<{ warning: string | null }> {
  const po = await tx.purchaseOrder.findUnique({
    where: { sourceOrderId: orderId },
    select: { id: true, poNo: true, status: true, note: true },
  });
  if (!po) return { warning: null };

  const cleanReason = reason.trim();
  if (po.status === "PENDING_APPROVAL") {
    const appendedNote = [
      po.note,
      `[ยกเลิกอัตโนมัติ] ออเดอร์ ${orderNo} ถูกยกเลิก${cleanReason ? `: ${cleanReason}` : ""}`,
    ]
      .filter(Boolean)
      .join("\n");
    await tx.purchaseOrder.update({
      where: { id: po.id },
      data: { status: "CANCELLED", closedAt: new Date(), note: appendedNote },
    });
    return { warning: null };
  }

  if (po.status === "OPEN" || po.status === "PARTIAL") {
    const appendedNote = [
      po.note,
      `[แจ้งเตือน] ออเดอร์ ${orderNo} ถูกยกเลิกแล้ว แต่ใบ PO นี้อนุมัติสั่งซื้อไปแล้ว`,
    ]
      .filter(Boolean)
      .join("\n");
    await tx.purchaseOrder.update({
      where: { id: po.id },
      data: { note: appendedNote },
    });
    return {
      warning: `ยกเลิกออเดอร์แล้ว แต่ใบสั่งซื้อ ${po.poNo} ถูกอนุมัติสั่งโรงงานไปแล้วจึงยังคงเปิดไว้ กรุณาตรวจสอบที่หน้าใบสั่งซื้อ (PO)`,
    };
  }

  return { warning: null };
}
