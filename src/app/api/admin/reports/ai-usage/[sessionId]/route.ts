import { NextResponse } from "next/server";
import { OWNER_ROLES, requireRole } from "@/lib/auth/rbac";
import { getAiUsageSessionEvents } from "@/services/ai-usage-report.service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const { sessionId } = await context.params;
  if (!sessionId || sessionId.length > 80) {
    return NextResponse.json({ error: "รหัสการสนทนาไม่ถูกต้อง" }, { status: 400 });
  }

  const events = await getAiUsageSessionEvents(sessionId);
  return NextResponse.json({ events });
}
