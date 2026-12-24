import type { Prisma } from "@prisma/client";
import {
  calculateOrderCommission,
  type CommissionSourceType,
} from "@/domain/sales-agent";

export {
  createPayoutBatches,
  listPayoutsForAdmin,
  markPayoutPaid,
} from "./commission-payout.service";

export async function createOrderCommissionInTx(
  tx: Prisma.TransactionClient,
  params: {
    orderId: string;
    dcId: string;
    attributedAgentId: string;
    orderedByAgentId?: string | null;
    subtotalBaht: number;
    discountBaht: number;
    saOrderRatePct?: number;
    customerSelfRatePct?: number;
  }
) {
  const sourceType: CommissionSourceType =
    params.orderedByAgentId && params.orderedByAgentId === params.attributedAgentId
      ? "SA_PLACED"
      : "CUSTOMER_SELF";

  const calc = calculateOrderCommission({
    subtotalBaht: params.subtotalBaht,
    discountBaht: params.discountBaht,
    sourceType,
    saOrderRatePct: params.saOrderRatePct,
    customerSelfRatePct: params.customerSelfRatePct,
  });

  return tx.commissionEntry.create({
    data: {
      orderId: params.orderId,
      dcId: params.dcId,
      agentId: params.attributedAgentId,
      sourceType,
      ratePct: calc.ratePct,
      baseAmountBaht: calc.baseAmountBaht,
      commissionBaht: calc.commissionBaht,
      status: "PENDING",
    },
  });
}

export async function markOrderCommissionEligibleInTx(
  tx: Prisma.TransactionClient,
  orderId: string,
  deliveredAt: Date = new Date()
): Promise<boolean> {
  const entry = await tx.commissionEntry.findUnique({
    where: { orderId },
    select: { id: true, status: true },
  });
  if (!entry || entry.status !== "PENDING") return false;

  await tx.commissionEntry.update({
    where: { id: entry.id },
    data: { status: "ELIGIBLE", deliveredAt },
  });
  return true;
}

export async function voidOrderCommissionInTx(
  tx: Prisma.TransactionClient,
  orderId: string,
  reason: string
): Promise<boolean> {
  const entry = await tx.commissionEntry.findUnique({
    where: { orderId },
    select: { id: true, status: true },
  });
  if (!entry || entry.status === "PAID" || entry.status === "VOIDED") return false;

  await tx.commissionEntry.update({
    where: { id: entry.id },
    data: { status: "VOIDED", voidReason: reason.trim() || "ออเดอร์ถูกยกเลิก" },
  });
  return true;
}
