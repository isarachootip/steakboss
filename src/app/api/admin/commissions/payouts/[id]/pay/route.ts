import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { assertDcAccess, MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { markPayoutPaidSchema } from "@/schemas/sales-agent.schema";
import { markPayoutPaid } from "@/services/commission.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const existing = await db.commissionPayout.findUnique({
    where: { id },
    select: { id: true, dcId: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "ไม่พบรอบจ่ายค่าคอมมิชชัน" }, { status: 404 });
  }
  if (!assertDcAccess(guard.session, existing.dcId)) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ยืนยันรอบจ่ายของ DC อื่น" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = markPayoutPaidSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลการโอนเงินไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const result = await markPayoutPaid(id, parsed.data, {
      userId: guard.session.userId,
      name: guard.session.name,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "ยืนยันการโอนค่าคอมมิชชันไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
