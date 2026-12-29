import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { stockMovementReportQuerySchema } from "@/schemas/stock-movement-report.schema";
import { getStockMovementReport } from "@/services/stock-movement-report.service";

export async function GET(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const parsed = stockMovementReportQuerySchema.safeParse({
    range: searchParams.get("range") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
    dcId: searchParams.get("dcId") ?? undefined,
    categoryId: searchParams.get("categoryId") ?? undefined,
    search: searchParams.get("search") ?? undefined,
    onlyMoved: searchParams.get("onlyMoved") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "พารามิเตอร์รายงานไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  const dcId = resolveEffectiveDcId(guard.session, parsed.data.dcId);

  try {
    const report = await getStockMovementReport({
      range: parsed.data.range,
      from: parsed.data.from,
      to: parsed.data.to,
      dcId,
      categoryId: parsed.data.categoryId,
      search: parsed.data.search,
      onlyMoved: parsed.data.onlyMoved,
    });
    return NextResponse.json({ report, dcId: dcId ?? null });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "ไม่สามารถสร้างรายงานความเคลื่อนไหวสต็อกได้";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
