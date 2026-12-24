import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { createSalesAgentSchema } from "@/schemas/sales-agent.schema";
import {
  createOrEnrollSalesAgent,
  listSalesAgentsForAdmin,
} from "@/services/sales-agent.service";

export async function GET(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const dcId = resolveEffectiveDcId(guard.session, searchParams.get("dcId"));
  const agents = await listSalesAgentsForAdmin(dcId);
  return NextResponse.json({ agents });
}

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = createSalesAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลตัวแทนขายไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  const effectiveDcId = resolveEffectiveDcId(guard.session, parsed.data.dcId);
  try {
    const agent = await createOrEnrollSalesAgent(
      { ...parsed.data, dcId: effectiveDcId ?? parsed.data.dcId },
      guard.session.userId
    );
    return NextResponse.json({ agent }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "เพิ่มตัวแทนขายไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
