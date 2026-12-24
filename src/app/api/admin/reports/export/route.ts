import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { exportOrdersCsv } from "@/services/report.service";

export async function GET(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const dcId = resolveEffectiveDcId(guard.session, searchParams.get("dcId"));
  const csv = await exportOrdersCsv(dcId);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="steakboss-orders-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
