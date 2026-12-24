import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { assertDcAccess, MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { updateSalesAgentSchema } from "@/schemas/sales-agent.schema";
import { updateSalesAgentByAdmin } from "@/services/sales-agent.service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const existing = await db.salesAgent.findUnique({
    where: { id },
    select: { id: true, dcId: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "ไม่พบตัวแทนขาย (SA)" }, { status: 404 });
  }
  if (!assertDcAccess(guard.session, existing.dcId)) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์แก้ไขตัวแทนของ DC อื่น" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateSalesAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" },
      { status: 400 }
    );
  }
  if (parsed.data.dcId && !assertDcAccess(guard.session, parsed.data.dcId)) {
    return NextResponse.json({ error: "เฉพาะ OWNER เท่านั้นที่ย้าย DC ตัวแทนได้" }, { status: 403 });
  }

  try {
    const agent = await updateSalesAgentByAdmin(id, parsed.data, guard.session.userId);
    return NextResponse.json({ agent });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "อัปเดตตัวแทนขายไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
