import type { Prisma } from "@prisma/client";
import { deductOrderStockInTx } from "./order-lifecycle.service";
import { ensurePostPaymentAutoPoInTx } from "./purchase-order-auto.service";

export interface PaidOrderFinalizeResult {
  deducted: boolean;
  shortages: string[];
  autoPo: { id: string; poNo: string } | null;
}

export async function finalizePaidOrderInTx(
  tx: Prisma.TransactionClient,
  params: {
    orderId: string;
    orderNo: string;
    customerName: string;
    customerPhone: string;
    actorId?: string | null;
  }
): Promise<PaidOrderFinalizeResult> {
  const deductRes = await deductOrderStockInTx(
    tx,
    params.orderId,
    params.orderNo,
    params.actorId ?? null
  );

  const autoPo =
    deductRes.shortageItems.length > 0
      ? await ensurePostPaymentAutoPoInTx(tx, {
          orderId: params.orderId,
          orderNo: params.orderNo,
          customerName: params.customerName,
          customerPhone: params.customerPhone,
          actorId: params.actorId ?? "SYSTEM",
          shortages: deductRes.shortageItems,
        })
      : null;

  return {
    deducted: deductRes.deducted,
    shortages: deductRes.shortages,
    autoPo,
  };
}

export function buildPaidShortageEventSuffix(res: {
  shortages: readonly string[];
  autoPo: { poNo: string } | null;
}): string {
  const parts: string[] = [];
  if (res.autoPo) {
    parts.push(`สร้าง Auto-PO ${res.autoPo.poNo} (OPEN) อัตโนมัติ`);
  }
  if (res.shortages.length > 0) {
    parts.push(`[สต็อกไม่พอ: ${res.shortages.join(", ")}]`);
  }
  return parts.length > 0 ? ` · ${parts.join(" · ")}` : "";
}
