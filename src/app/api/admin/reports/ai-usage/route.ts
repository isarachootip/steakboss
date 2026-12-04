import { NextResponse } from "next/server";
import { OWNER_ROLES, requireRole } from "@/lib/auth/rbac";
import { aiUsageReportQuerySchema } from "@/schemas/ai-usage.schema";
import { buildAiUsageReport } from "@/services/ai-usage-report.service";

export async function GET(req: Request) {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const rawQuery = {
    preset: searchParams.get("preset") ?? undefined,
    from: searchParams.get("from") || undefined,
    to: searchParams.get("to") || undefined,
    category: searchParams.get("category") || undefined,
    channel: searchParams.get("channel") || undefined,
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  };

  const parsed = aiUsageReportQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return NextResponse.json({ error: "พารามิเตอร์กรองรายงานไม่ถูกต้อง" }, { status: 400 });
  }

  const report = await buildAiUsageReport(parsed.data);
  return NextResponse.json({ report });
}
