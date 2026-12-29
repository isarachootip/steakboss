import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { canBindCustomerToAgent, normalizeAgentCode } from "@/domain/sales-agent";

export async function bindCustomerToAgentByCode(
  customerUserId: string,
  rawAgentCode: string,
  client: PrismaClient = db
) {
  const code = normalizeAgentCode(rawAgentCode);
  const [customer, agent] = await Promise.all([
    client.user.findUnique({
      where: { id: customerUserId },
      select: { id: true, referredByAgentId: true },
    }),
    client.salesAgent.findUnique({
      where: { agentCode: code },
      select: { id: true, userId: true, agentCode: true, status: true, dcId: true },
    }),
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
    return {
      bound: false,
      alreadyBound: Boolean(customer.referredByAgentId),
      reason: check.reason,
      agentCode: agent.agentCode,
    };
  }

  await client.user.update({
    where: { id: customer.id },
    data: { referredByAgentId: agent.id, referredAt: new Date() },
  });
  return {
    bound: true,
    alreadyBound: false,
    agentId: agent.id,
    agentCode: agent.agentCode,
  };
}
