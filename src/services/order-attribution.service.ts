import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { canBindCustomerToAgent } from "@/domain/sales-agent";
import { getOrEnsureDefaultDc } from "./dc-defaults.service";

export interface ResolvedOrderAttribution {
  dcId: string;
  attributedAgentId: string | null;
  orderedByAgentId: string | null;
  commissionRatePct: number;
  shouldBindCustomerUserId: string | null;
  bindAgentId: string | null;
}

export async function resolveOrderAttribution(params: {
  customerUserId?: string;
  customerPhone: string;
  orderedByAgentId?: string;
  preferredDcId?: string;
  saOrderCommissionPct: number;
  saSelfOrderCommissionPct: number;
}): Promise<ResolvedOrderAttribution> {
  const customerUser = params.customerUserId
    ? await db.user.findUnique({
        where: { id: params.customerUserId },
        select: {
          id: true,
          referredByAgentId: true,
          referredByAgent: { select: { id: true, dcId: true, status: true, userId: true } },
        },
      })
    : await db.user.findUnique({
        where: { phone: params.customerPhone },
        select: {
          id: true,
          referredByAgentId: true,
          referredByAgent: { select: { id: true, dcId: true, status: true, userId: true } },
        },
      });

  const activeExistingAgent =
    customerUser?.referredByAgent?.status === "ACTIVE"
      ? customerUser.referredByAgent
      : null;

  if (params.orderedByAgentId) {
    const placingAgent = await db.salesAgent.findUnique({
      where: { id: params.orderedByAgentId },
      select: { id: true, dcId: true, status: true, userId: true },
    });
    if (!placingAgent || placingAgent.status !== "ACTIVE") {
      throw new Error("บัญชีตัวแทนขาย (SA) ของคุณไม่ได้อยู่ในสถานะใช้งาน");
    }

    const attributed = activeExistingAgent ?? placingAgent;
    const isSamePlacingAgent = attributed.id === placingAgent.id;
    const canBind =
      customerUser &&
      canBindCustomerToAgent({
        existingAgentId: customerUser.referredByAgentId,
        candidateAgentId: placingAgent.id,
        candidateAgentStatus: placingAgent.status,
        customerUserId: customerUser.id,
        agentUserId: placingAgent.userId,
      }).allowed;

    return {
      dcId: attributed.dcId,
      attributedAgentId: attributed.id,
      orderedByAgentId: placingAgent.id,
      commissionRatePct: isSamePlacingAgent
        ? params.saOrderCommissionPct
        : params.saSelfOrderCommissionPct,
      shouldBindCustomerUserId: canBind && customerUser ? customerUser.id : null,
      bindAgentId: canBind ? placingAgent.id : null,
    };
  }

  if (activeExistingAgent) {
    return {
      dcId: activeExistingAgent.dcId,
      attributedAgentId: activeExistingAgent.id,
      orderedByAgentId: null,
      commissionRatePct: params.saSelfOrderCommissionPct,
      shouldBindCustomerUserId: null,
      bindAgentId: null,
    };
  }

  const dcId = params.preferredDcId ?? (await getOrEnsureDefaultDc()).id;
  return {
    dcId,
    attributedAgentId: null,
    orderedByAgentId: null,
    commissionRatePct: 0,
    shouldBindCustomerUserId: null,
    bindAgentId: null,
  };
}

export async function bindAttributedCustomerInTx(
  tx: Prisma.TransactionClient,
  attr: ResolvedOrderAttribution
): Promise<void> {
  if (!attr.shouldBindCustomerUserId || !attr.bindAgentId) return;
  await tx.user.update({
    where: { id: attr.shouldBindCustomerUserId },
    data: { referredByAgentId: attr.bindAgentId, referredAt: new Date() },
  });
}
