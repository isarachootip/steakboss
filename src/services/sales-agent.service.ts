import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { normalizePhone } from "@/domain/order";
import {
  assertCanEnrollUserAsSalesAgent,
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
export { bindCustomerToAgentByCode } from "./sales-agent-referral.service";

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
  const cleanEmail = input.email?.trim().toLowerCase() || undefined;
  const hashedPassword = input.password ? hashPassword(input.password) : undefined;

  return client.$transaction(async (tx) => {
    let userId = input.userId;
    if (userId) {
      const targetUser = await tx.user.findUnique({ where: { id: userId }, select: { id: true, role: true } });
      if (!targetUser) throw new Error("ไม่พบบัญชีผู้ใช้งานในระบบ");
      assertCanEnrollUserAsSalesAgent(targetUser.role);
    } else {
      const phone = input.phone ? normalizePhone(input.phone) : undefined;
      const existing = phone
        ? await tx.user.findUnique({ where: { phone } })
        : cleanEmail
          ? await tx.user.findUnique({ where: { email: cleanEmail } })
          : null;
      if (existing) {
        assertCanEnrollUserAsSalesAgent(existing.role);
        userId = existing.id;
      } else {
        if (!input.name) throw new Error("กรุณาระบุชื่อตัวแทนขาย");
        if (cleanEmail) {
          const dupEmail = await tx.user.findUnique({ where: { email: cleanEmail }, select: { id: true, role: true } });
          if (dupEmail) {
            assertCanEnrollUserAsSalesAgent(dupEmail.role);
            throw new Error(`อีเมล ${cleanEmail} ถูกใช้งานแล้ว`);
          }
        }
        const created = await tx.user.create({
          data: {
            name: input.name,
            phone: phone || null,
            email: cleanEmail || null,
            passwordHash: hashedPassword ?? null,
            role: "SALES_AGENT",
            dcId,
            canBuyWholesale: Boolean(input.canBuyWholesale),
          },
        });
        userId = created.id;
      }
    }

    if (cleanEmail) {
      const dupEmail = await tx.user.findUnique({ where: { email: cleanEmail }, select: { id: true, role: true } });
      if (dupEmail && dupEmail.id !== userId) {
        assertCanEnrollUserAsSalesAgent(dupEmail.role);
        throw new Error(`อีเมล ${cleanEmail} ถูกใช้งานโดยบัญชีอื่นแล้ว`);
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
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(hashedPassword ? { passwordHash: hashedPassword } : {}),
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
  const cleanEmail = input.email?.trim().toLowerCase() || undefined;
  const hashedPassword = input.password ? hashPassword(input.password) : undefined;

  return client.$transaction(async (tx) => {
    if (cleanEmail) {
      const dupEmail = await tx.user.findUnique({ where: { email: cleanEmail }, select: { id: true } });
      if (dupEmail && dupEmail.id !== existing.userId) {
        throw new Error(`อีเมล ${cleanEmail} ถูกใช้งานโดยบัญชีอื่นแล้ว`);
      }
    }

    if (input.dcId || input.canBuyWholesale !== undefined || cleanEmail || hashedPassword) {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          ...(input.dcId ? { dcId: input.dcId } : {}),
          ...(input.canBuyWholesale !== undefined ? { canBuyWholesale: input.canBuyWholesale } : {}),
          ...(cleanEmail ? { email: cleanEmail } : {}),
          ...(hashedPassword ? { passwordHash: hashedPassword } : {}),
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
