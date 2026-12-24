import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { createOperatingExpenseSchema } from "@/schemas/expense.schema";
import { createOperatingExpense, getExpenseReport } from "@/services/expense.service";
import type { ReportRange } from "@/services/report.service";

const VALID_RANGES = new Set<ReportRange>(["7d", "30d", "90d", "all"]);

export async function GET(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const rawRange = (searchParams.get("range") || "30d") as ReportRange;
  const range: ReportRange = VALID_RANGES.has(rawRange) ? rawRange : "30d";
  const dcId = resolveEffectiveDcId(guard.session, searchParams.get("dcId"));

  const report = await getExpenseReport(range, dcId);
  return NextResponse.json({ report, dcId: dcId ?? null });
}

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const parsed = createOperatingExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลค่าใช้จ่ายไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const reqDcId = typeof body?.dcId === "string" ? body.dcId : null;
    const dcId = resolveEffectiveDcId(guard.session, reqDcId) ?? null;

    const expense = await createOperatingExpense(parsed.data, {
      userId: guard.session.userId,
      name: guard.session.name,
      dcId,
    });
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "บันทึกค่าใช้จ่ายไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
