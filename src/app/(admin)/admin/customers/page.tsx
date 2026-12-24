import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession, type UserRole } from "@/lib/auth/session";
import { MANAGER_ROLES, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { listCrmCustomers } from "@/services/customer-crm.service";
import {
  CustomersCrmManager,
  type AgentOption,
  type SerializedCrmCustomer,
} from "@/components/admin/CustomersCrmManager";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const session = await getSession();
  if (!session) redirect("/admin-login");

  const live = await db.user.findUnique({
    where: { id: session.userId },
    select: { role: true, isActive: true, dcId: true },
  });
  if (!live || !live.isActive || !MANAGER_ROLES.includes(live.role as UserRole)) {
    redirect("/admin");
  }

  const dcScope = resolveEffectiveDcId(
    { role: live.role as UserRole, dcId: live.dcId },
    null
  );

  const [customers, activeAgents] = await Promise.all([
    listCrmCustomers(db, dcScope),
    db.salesAgent.findMany({
      where: { status: "ACTIVE", ...(dcScope ? { dcId: dcScope } : {}) },
      select: {
        id: true,
        agentCode: true,
        user: { select: { name: true } },
        dc: { select: { code: true } },
      },
      orderBy: { agentCode: "asc" },
    }),
  ]);

  const serialized: SerializedCrmCustomer[] = customers.map((c) => ({
    ...c,
    lastActivityAt: c.lastActivityAt.toISOString(),
  }));

  const agentOptions: AgentOption[] = activeAgents.map((a) => ({
    id: a.id,
    agentCode: a.agentCode,
    name: a.user.name,
    dcCode: a.dc.code,
  }));

  return <CustomersCrmManager initialCustomers={serialized} agents={agentOptions} />;
}
