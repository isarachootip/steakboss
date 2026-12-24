import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { createOperatingIncomeSchema } from "@/schemas/income.schema";
import { createOperatingIncome } from "@/services/income.service";

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const parsed = createOperatingIncomeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลรายรับไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const reqDcId = typeof body?.dcId === "string" ? body.dcId : null;
    const dcId = resolveEffectiveDcId(guard.session, reqDcId) ?? null;

    const income = await createOperatingIncome(parsed.data, {
      userId: guard.session.userId,
      name: guard.session.name,
      dcId,
    });
    return NextResponse.json({ income }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "บันทึกรายรับไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
