import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { normalizePhone } from "@/domain/order";
import {
  canBindCustomerToAgent,
  computeNextCycleWindow,
  DEFAULT_SA_ANNUAL_QUOTA_BAHT,
  generateAgentCode,
  normalizeAgentCode,
} from "@/domain/sales-agent";
import type {
  CreateSalesAgentInput,
  UpdateSalesAgentInput,
} from "@/schemas/sales-agent.schema";
import { getOrEnsureDefaultDc } from "./dc-defaults.service";

export {
  computeAgentDeliveredCycleVolume,
  listSalesAgentsForAdmin,
} from "./sales-agent-query.service";

type DbOrTx = PrismaClient | Prisma.TransactionClient;

async function allocateAgentCode(tx: DbOrTx, preferred?: string): Promise<string> {
  const clean = preferred ? normalizeAgentCode(preferred) : "";
  if (clean) {
    const dup = await tx.salesAgent.findUnique({ where: { agentCode: clean }, select: { id: true } });
    if (dup) throw new Error(`รหัสตัวแทนขาย ${clean} ถูกใช้งานแล้ว`);
    return clean;
  }
  const count = await tx.salesAgent.count();
  for (let i = 1; i <= 50; i++) {
    const candidate = generateAgentCode(count + i);
    const exists = await tx.salesAgent.findUnique({
      where: { agentCode: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
  }
  return `SA-${Date.now().toString().slice(-6)}`;
}

export async function createOrEnrollSalesAgent(
  input: CreateSalesAgentInput,
  actorId: string,
  client: PrismaClient = db
) {
  const dcId = input.dcId ?? (await getOrEnsureDefaultDc(client)).id;
  const now = new Date();
  const { cycleStartsAt, cycleEndsAt } = computeNextCycleWindow(now);
  const targetStatus = input.status ?? "ACTIVE";

  return client.$transaction(async (tx) => {
    let userId = input.userId;
    if (!userId) {
      const phone = input.phone ? normalizePhone(input.phone) : undefined;
      const email = input.email?.trim().toLowerCase() || undefined;
      const existing = phone
        ? await tx.user.findUnique({ where: { phone } })
        : email
          ? await tx.user.findUnique({ where: { email } })
          : null;
      if (existing) {
        userId = existing.id;
      } else {
        if (!input.name) throw new Error("กรุณาระบุชื่อตัวแทนขาย");
        const created = await tx.user.create({
          data: {
            name: input.name,
            phone: phone || null,
            email: email || null,
            role: "SALES_AGENT",
            dcId,
            canBuyWholesale: Boolean(input.canBuyWholesale),
          },
        });
        userId = created.id;
      }
    }

    const existingAgent = await tx.salesAgent.findUnique({ where: { userId } });
    if (existingAgent) throw new Error("ผู้ใช้งานนี้มีบัญชีตัวแทนขาย (SA) อยู่แล้ว");

    const agentCode = await allocateAgentCode(tx, input.agentCode);
    await tx.user.update({
      where: { id: userId },
      data: {
        role: "SALES_AGENT",
        dcId,
        ...(input.canBuyWholesale !== undefined ? { canBuyWholesale: input.canBuyWholesale } : {}),
      },
    });

    return tx.salesAgent.create({
      data: {
        userId,
        dcId,
        agentCode,
        status: targetStatus,
        bankName: input.bankName,
        bankAccountNo: input.bankAccountNo,
        bankAccountName: input.bankAccountName,
        promptpayId: input.promptpayId,
        annualQuotaBaht: input.annualQuotaBaht ?? DEFAULT_SA_ANNUAL_QUOTA_BAHT,
        cycleStartsAt,
        cycleEndsAt,
        approvedById: targetStatus === "ACTIVE" ? actorId : null,
        approvedAt: targetStatus === "ACTIVE" ? now : null,
      },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true, lineUserId: true, canBuyWholesale: true } },
        dc: { select: { id: true, code: true, name: true } },
      },
    });
  });
}

export async function updateSalesAgentByAdmin(
  agentId: string,
  input: UpdateSalesAgentInput,
  actorId: string,
  client: PrismaClient = db
) {
  const existing = await client.salesAgent.findUnique({ where: { id: agentId } });
  if (!existing) throw new Error("ไม่พบข้อมูลตัวแทนขาย (SA)");

  const now = new Date();
  const nextCycle = input.renewCycle ? computeNextCycleWindow(now) : null;
  const approvingNow = input.status === "ACTIVE" && existing.status !== "ACTIVE";

  return client.$transaction(async (tx) => {
    if (input.dcId || input.canBuyWholesale !== undefined) {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          ...(input.dcId ? { dcId: input.dcId } : {}),
          ...(input.canBuyWholesale !== undefined ? { canBuyWholesale: input.canBuyWholesale } : {}),
        },
      });
    }
    return tx.salesAgent.update({
      where: { id: agentId },
      data: {
        ...(input.dcId ? { dcId: input.dcId } : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.bankName !== undefined ? { bankName: input.bankName } : {}),
        ...(input.bankAccountNo !== undefined ? { bankAccountNo: input.bankAccountNo } : {}),
        ...(input.bankAccountName !== undefined ? { bankAccountName: input.bankAccountName } : {}),
        ...(input.promptpayId !== undefined ? { promptpayId: input.promptpayId } : {}),
        ...(input.annualQuotaBaht !== undefined ? { annualQuotaBaht: input.annualQuotaBaht } : {}),
        ...(approvingNow ? { approvedById: actorId, approvedAt: now, expiredAt: null } : {}),
        ...(nextCycle ? { cycleStartsAt: nextCycle.cycleStartsAt, cycleEndsAt: nextCycle.cycleEndsAt, expiredAt: null } : {}),
      },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true, canBuyWholesale: true } },
        dc: { select: { id: true, code: true, name: true } },
      },
    });
  });
}

export async function bindCustomerToAgentByCode(
  customerUserId: string,
  rawAgentCode: string,
  client: PrismaClient = db
) {
  const code = normalizeAgentCode(rawAgentCode);
  const [customer, agent] = await Promise.all([
    client.user.findUnique({ where: { id: customerUserId }, select: { id: true, referredByAgentId: true } }),
    client.salesAgent.findUnique({ where: { agentCode: code }, select: { id: true, userId: true, agentCode: true, status: true, dcId: true } }),
  ]);
  if (!customer) throw new Error("ไม่พบบัญชีลูกค้า");
  if (!agent) throw new Error("ไม่พบรหัสตัวแทนขายนี้ในระบบ");

  const check = canBindCustomerToAgent({
    existingAgentId: customer.referredByAgentId,
    candidateAgentId: agent.id,
    candidateAgentStatus: agent.status,
    customerUserId: customer.id,
    agentUserId: agent.userId,
  });
  if (!check.allowed) {
    return { bound: false, alreadyBound: Boolean(customer.referredByAgentId), reason: check.reason, agentCode: agent.agentCode };
  }

  await client.user.update({
    where: { id: customer.id },
    data: { referredByAgentId: agent.id, referredAt: new Date() },
  });
  return { bound: true, alreadyBound: false, agentId: agent.id, agentCode: agent.agentCode };
}
