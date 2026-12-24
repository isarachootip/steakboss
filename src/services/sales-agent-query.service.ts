import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { roundBaht } from "@/domain/money";
import { evaluateAnnualQuota } from "@/domain/sales-agent";

type DbOrTx = PrismaClient | Prisma.TransactionClient;

export async function computeAgentDeliveredCycleVolume(
  agent: { id: string; userId: string; cycleStartsAt: Date; cycleEndsAt: Date },
  client: DbOrTx = db
): Promise<number> {
  const orders = await client.order.findMany({
    where: {
      status: "DELIVERED",
      updatedAt: { gte: agent.cycleStartsAt, lt: agent.cycleEndsAt },
      OR: [{ userId: agent.userId }, { attributedAgentId: agent.id }],
    },
    select: { subtotalBaht: true, discountBaht: true },
  });
  let total = 0;
  for (const o of orders) {
    total += Math.max(0, o.subtotalBaht - o.discountBaht);
  }
  return roundBaht(total);
}

export async function listSalesAgentsForAdmin(dcId?: string, client: PrismaClient = db) {
  const agents = await client.salesAgent.findMany({
    where: dcId ? { dcId } : undefined,
    include: {
      user: { select: { id: true, name: true, phone: true, email: true, lineUserId: true, canBuyWholesale: true } },
      dc: { select: { id: true, code: true, name: true } },
      _count: { select: { referredCustomers: true, commissionEntries: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  return Promise.all(
    agents.map(async (a) => {
      const [deliveredVolume, pendingAgg, eligibleAgg, paidAgg] = await Promise.all([
        computeAgentDeliveredCycleVolume(a, client),
        client.commissionEntry.aggregate({ where: { agentId: a.id, status: "PENDING" }, _sum: { commissionBaht: true } }),
        client.commissionEntry.aggregate({ where: { agentId: a.id, status: "ELIGIBLE" }, _sum: { commissionBaht: true } }),
        client.commissionEntry.aggregate({ where: { agentId: a.id, status: "PAID" }, _sum: { commissionBaht: true } }),
      ]);
      const quota = evaluateAnnualQuota({
        deliveredVolumeBaht: deliveredVolume,
        quotaBaht: a.annualQuotaBaht,
        cycleEndsAt: a.cycleEndsAt,
      });
      return {
        ...a,
        quota,
        commissionSummary: {
          pendingBaht: roundBaht(pendingAgg._sum.commissionBaht ?? 0),
          eligibleBaht: roundBaht(eligibleAgg._sum.commissionBaht ?? 0),
          paidBaht: roundBaht(paidAgg._sum.commissionBaht ?? 0),
        },
      };
    })
  );
}
