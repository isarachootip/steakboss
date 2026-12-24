import { NextResponse } from "next/server";
import { assertDcAccess, MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { adjustDcStockSchema } from "@/schemas/dc-factory.schema";
import { adjustDcStockManual, listDcProductStocks } from "@/services/dc.service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!assertDcAccess(guard.session, id)) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ดูสต็อกของ DC นี้" }, { status: 403 });
  }

  const stocks = await listDcProductStocks(id);
  return NextResponse.json({ stocks });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!assertDcAccess(guard.session, id)) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ปรับสต็อกของ DC นี้" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = adjustDcStockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลปรับสต็อกไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const res = await adjustDcStockManual(id, parsed.data, guard.session.userId);
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "ปรับสต็อกไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
