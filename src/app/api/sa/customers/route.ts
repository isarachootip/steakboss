import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAgentSession } from "@/lib/auth/rbac";
import { listSaCustomers } from "@/services/sales-agent-portal.service";

export async function GET() {
  const guard = await requireAgentSession();
  if (!guard.ok) return guard.response;

  const agent = await db.salesAgent.findUnique({
    where: { userId: guard.session.userId },
    select: { id: true },
  });
  if (!agent) {
    return NextResponse.json({ error: "ไม่พบโปรไฟล์ตัวแทนขาย" }, { status: 404 });
  }

  const customers = await listSaCustomers(agent.id);
  return NextResponse.json({ customers });
}
