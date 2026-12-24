import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { deleteOperatingIncome } from "@/services/income.service";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const dcScope = resolveEffectiveDcId(guard.session, null);
    await deleteOperatingIncome(id, dcScope);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "ลบรายการรายรับไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
