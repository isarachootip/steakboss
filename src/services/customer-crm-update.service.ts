import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";

export const updateCrmCustomerSchema = z
  .object({
    canBuyWholesale: z.boolean().optional(),
    referredByAgentId: z.string().trim().min(1).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: "ไม่มีข้อมูลที่ต้องการอัปเดต",
  });

export type UpdateCrmCustomerInput = z.infer<typeof updateCrmCustomerSchema>;

const CUSTOMER_ROLES = ["CUSTOMER", "WHOLESALE"];

export async function updateCrmCustomer(
  userId: string,
  input: UpdateCrmCustomerInput,
  dcScope?: string,
  client: PrismaClient = db
) {
  const user = await client.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
  if (!user || !CUSTOMER_ROLES.includes(user.role)) {
    throw new Error("ไม่พบบัญชีลูกค้านี้ในระบบ");
  }

  if (input.referredByAgentId) {
    const agent = await client.salesAgent.findUnique({
      where: { id: input.referredByAgentId },
      select: { id: true, dcId: true, status: true },
    });
    if (!agent || agent.status !== "ACTIVE") {
      throw new Error("ไม่พบตัวแทน SA ที่ใช้งานอยู่");
    }
    if (dcScope && agent.dcId !== dcScope) {
      throw new Error("ไม่สามารถผูกตัวแทน SA ของศูนย์กระจายสินค้าอื่นได้");
    }
  }

  const updated = await client.user.update({
    where: { id: userId },
    data: {
      ...(input.canBuyWholesale !== undefined
        ? { canBuyWholesale: input.canBuyWholesale }
        : {}),
      ...(input.referredByAgentId !== undefined
        ? { referredByAgentId: input.referredByAgentId }
        : {}),
    },
    include: {
      referredByAgent: {
        select: {
          id: true,
          agentCode: true,
          user: { select: { name: true } },
          dc: { select: { code: true } },
        },
      },
    },
  });

  return {
    userId: updated.id,
    canBuyWholesale: updated.canBuyWholesale || updated.role === "WHOLESALE",
    referredByAgentId: updated.referredByAgentId ?? null,
    referredByAgent: updated.referredByAgent
      ? {
          id: updated.referredByAgent.id,
          agentCode: updated.referredByAgent.agentCode,
          name: updated.referredByAgent.user.name,
          dcCode: updated.referredByAgent.dc.code,
        }
      : null,
  };
}
