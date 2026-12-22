import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { createOperatingIncomeSchema } from "@/schemas/income.schema";
import { createOperatingIncome } from "@/services/income.service";

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body: unknown = await req.json();
    const parsed = createOperatingIncomeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลรายรับไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const income = await createOperatingIncome(parsed.data, {
      userId: guard.session.userId,
      name: guard.session.name,
    });
    return NextResponse.json({ income }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "บันทึกรายรับไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
