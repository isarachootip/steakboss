import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import {
  computeNextCycleWindow,
  DEFAULT_SA_ANNUAL_QUOTA_BAHT,
} from "../src/domain/sales-agent";

interface DemoAccountSpec {
  email: string;
  phone?: string;
  name: string;
  role: "ADMIN" | "SALES_AGENT" | "FACTORY" | "CUSTOMER";
  pass: string;
  dcId?: string;
  factoryId?: string;
  canBuyWholesale?: boolean;
}

/**
 * Ensures idempotent ready-to-test accounts exist for all 5 core use-case user types:
 * 1. Admin (OWNER - seeded in seed.ts)
 * 2. DC Manager (ADMIN bound to default DC)
 * 3. Sales Agent (SALES_AGENT + active SalesAgent profile bound to default DC)
 * 4. Factory Staff (FACTORY bound to default Factory)
 * 5. Customer (CUSTOMER with web email/phone + password login)
 */
export async function seedRoleUseCaseAccounts(
  prisma: PrismaClient,
  refs: { defaultDcId: string; defaultFactoryId: string }
): Promise<void> {
  const specs: readonly DemoAccountSpec[] = [
    {
      email: "dc@steakboss.local",
      name: "ผู้จัดการศูนย์กระจายสินค้า (DC หลัก)",
      role: "ADMIN",
      pass: "dc1234",
      dcId: refs.defaultDcId,
    },
    {
      email: "agent@steakboss.local",
      phone: "0891112222",
      name: "ตัวแทนขาย Steakboss (SA)",
      role: "SALES_AGENT",
      pass: "agent1234",
      dcId: refs.defaultDcId,
      canBuyWholesale: true,
    },
    {
      email: "factory@steakboss.local",
      name: "ผู้ดูแลโรงงานอ่างทอง",
      role: "FACTORY",
      pass: "factory1234",
      factoryId: refs.defaultFactoryId,
    },
    {
      email: "customer@steakboss.local",
      phone: "0893334444",
      name: "ลูกค้าทั่วไป Steakboss",
      role: "CUSTOMER",
      pass: "cust1234",
    },
  ];

  let agentUserId: string | null = null;

  for (const s of specs) {
    const existing = await prisma.user.findUnique({
      where: { email: s.email },
      select: { id: true, passwordHash: true, dcId: true, factoryId: true },
    });

    if (!existing) {
      const phoneDup = s.phone
        ? await prisma.user.findUnique({ where: { phone: s.phone }, select: { id: true } })
        : null;
      const created = await prisma.user.create({
        data: {
          email: s.email,
          phone: phoneDup ? null : (s.phone ?? null),
          name: s.name,
          role: s.role,
          dcId: s.dcId ?? null,
          factoryId: s.factoryId ?? null,
          canBuyWholesale: Boolean(s.canBuyWholesale),
          isActive: true,
          passwordHash: hashPassword(s.pass),
        },
        select: { id: true },
      });
      if (s.role === "SALES_AGENT") agentUserId = created.id;
    } else {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          ...(!existing.passwordHash ? { passwordHash: hashPassword(s.pass), isActive: true } : {}),
          ...(s.dcId && !existing.dcId ? { dcId: s.dcId } : {}),
          ...(s.factoryId && !existing.factoryId ? { factoryId: s.factoryId } : {}),
        },
      });
      if (s.role === "SALES_AGENT") agentUserId = existing.id;
    }
  }

  if (agentUserId) {
    const existingSa = await prisma.salesAgent.findUnique({
      where: { userId: agentUserId },
      select: { id: true },
    });
    if (!existingSa) {
      const now = new Date();
      const { cycleStartsAt, cycleEndsAt } = computeNextCycleWindow(now);
      const codeDup = await prisma.salesAgent.findUnique({
        where: { agentCode: "SA-0001" },
        select: { id: true },
      });
      await prisma.salesAgent.create({
        data: {
          userId: agentUserId,
          dcId: refs.defaultDcId,
          agentCode: codeDup ? `SA-DEMO-${Date.now().toString().slice(-4)}` : "SA-0001",
          status: "ACTIVE",
          promptpayId: "0891112222",
          annualQuotaBaht: DEFAULT_SA_ANNUAL_QUOTA_BAHT,
          cycleStartsAt,
          cycleEndsAt,
          approvedAt: now,
        },
      });
    }
  }
}
