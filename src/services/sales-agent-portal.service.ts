import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { roundBaht } from "@/domain/money";
import { evaluateAnnualQuota } from "@/domain/sales-agent";
import { computeAgentDeliveredCycleVolume } from "./sales-agent.service";

export function buildSaReferralUrl(agentCode: string): string {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const liffId = process.env.NEXT_PUBLIC_LINE_LIFF_ID?.trim() || "";
  return liffId
    ? `https://liff.line.me/${liffId}?next=${encodeURIComponent(`/?ref=${agentCode}`)}`
    : `${appUrl}/liff?ref=${encodeURIComponent(agentCode)}`;
}

export async function getSaDashboardForUser(
  userId: string,
  client: PrismaClient = db
) {
  const agent = await client.salesAgent.findUnique({
    where: { userId },
    include: {
      user: { select: { id: true, name: true, phone: true, lineUserId: true, linePictureUrl: true, canBuyWholesale: true } },
      dc: { select: { id: true, code: true, name: true, phone: true, lineOaUrl: true } },
    },
  });
  if (!agent) return null;

  const [deliveredVolume, pendingAgg, eligibleAgg, paidAgg, customerCount, recentEntries, payouts] =
    await Promise.all([
      computeAgentDeliveredCycleVolume(agent, client),
      client.commissionEntry.aggregate({
        where: { agentId: agent.id, status: "PENDING" },
        _sum: { commissionBaht: true },
        _count: { id: true },
      }),
      client.commissionEntry.aggregate({
        where: { agentId: agent.id, status: "ELIGIBLE" },
        _sum: { commissionBaht: true },
        _count: { id: true },
      }),
      client.commissionEntry.aggregate({
        where: { agentId: agent.id, status: "PAID" },
        _sum: { commissionBaht: true },
        _count: { id: true },
      }),
      client.user.count({ where: { referredByAgentId: agent.id } }),
      client.commissionEntry.findMany({
        where: { agentId: agent.id },
        include: {
          order: {
            select: { orderNo: true, customerName: true, status: true, totalBaht: true, createdAt: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      client.commissionPayout.findMany({
        where: { agentId: agent.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

  const referralUrl = buildSaReferralUrl(agent.agentCode);

  const quota = evaluateAnnualQuota({
    deliveredVolumeBaht: deliveredVolume,
    quotaBaht: agent.annualQuotaBaht,
    cycleEndsAt: agent.cycleEndsAt,
  });

  return {
    agent: {
      id: agent.id,
      agentCode: agent.agentCode,
      status: agent.status,
      bankName: agent.bankName,
      bankAccountNo: agent.bankAccountNo,
      bankAccountName: agent.bankAccountName,
      promptpayId: agent.promptpayId,
      cycleStartsAt: agent.cycleStartsAt.toISOString(),
      cycleEndsAt: agent.cycleEndsAt.toISOString(),
      expiredAt: agent.expiredAt?.toISOString() ?? null,
      user: agent.user,
      dc: agent.dc,
    },
    referralUrl,
    customerCount,
    quota,
    summary: {
      pendingBaht: roundBaht(pendingAgg._sum.commissionBaht ?? 0),
      pendingCount: pendingAgg._count.id,
      eligibleBaht: roundBaht(eligibleAgg._sum.commissionBaht ?? 0),
      eligibleCount: eligibleAgg._count.id,
      paidBaht: roundBaht(paidAgg._sum.commissionBaht ?? 0),
      paidCount: paidAgg._count.id,
    },
    recentEntries: recentEntries.map((e) => ({
      id: e.id,
      orderNo: e.order.orderNo,
      customerName: e.order.customerName,
      orderStatus: e.order.status,
      sourceType: e.sourceType,
      ratePct: e.ratePct,
      baseAmountBaht: e.baseAmountBaht,
      commissionBaht: e.commissionBaht,
      status: e.status,
      deliveredAt: e.deliveredAt?.toISOString() ?? null,
      createdAt: e.createdAt.toISOString(),
    })),
    payouts: payouts.map((p) => ({
      id: p.id,
      payoutNo: p.payoutNo,
      periodLabel: p.periodLabel,
      entryCount: p.entryCount,
      totalAmountBaht: p.totalAmountBaht,
      status: p.status,
      slipUrl: p.slipUrl,
      transferRef: p.transferRef,
      paidAt: p.paidAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    })),
  };
}

export async function listSaCustomers(agentId: string, client: PrismaClient = db) {
  const customers = await client.user.findMany({
    where: { referredByAgentId: agentId },
    select: {
      id: true,
      name: true,
      phone: true,
      lineUserId: true,
      referredAt: true,
      orders: {
        where: { status: { not: "CANCELLED" } },
        select: { id: true, totalBaht: true, status: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { referredAt: "desc" },
  });

  return customers.map((c) => {
    const deliveredSpentBaht = roundBaht(
      c.orders
        .filter((o) => o.status === "DELIVERED")
        .reduce((sum, o) => sum + o.totalBaht, 0)
    );
    return {
      id: c.id,
      name: c.name,
      phone: c.phone ?? "",
      hasLine: Boolean(c.lineUserId),
      referredAt: c.referredAt?.toISOString() ?? null,
      orderCount: c.orders.length,
      deliveredSpentBaht,
      lastOrderAt: c.orders[0]?.createdAt.toISOString() ?? null,
    };
  });
}
