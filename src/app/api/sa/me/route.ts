import { NextResponse } from "next/server";
import { requireAgentSession } from "@/lib/auth/rbac";
import { getSaDashboardForUser } from "@/services/sales-agent-portal.service";

export async function GET() {
  const guard = await requireAgentSession();
  if (!guard.ok) return guard.response;

  const dashboard = await getSaDashboardForUser(guard.session.userId);
  if (!dashboard) {
    return NextResponse.json(
      { error: "ไม่พบข้อมูลตัวแทนขาย (SA) สำหรับบัญชีนี้" },
      { status: 404 }
    );
  }
  return NextResponse.json(dashboard);
}
