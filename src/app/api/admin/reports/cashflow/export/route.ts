import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { exportCashflowCsv } from "@/services/cashflow.service";
import type { ReportRange } from "@/services/report.service";

const VALID_RANGES = new Set<ReportRange>(["7d", "30d", "90d", "all"]);

export async function GET(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const rawRange = (searchParams.get("range") || "30d") as ReportRange;
  const range: ReportRange = VALID_RANGES.has(rawRange) ? rawRange : "30d";
  const dcId = resolveEffectiveDcId(guard.session, searchParams.get("dcId"));

  const csv = await exportCashflowCsv(range, dcId);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="steakboss-cashflow-${range}.csv"`,
    },
  });
}
