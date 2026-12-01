import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { adminReviewPoSlipSchema } from "@/schemas/quick-po.schema";
import { reviewQuickPoCustomerSlip } from "@/services/quick-po.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = adminReviewPoSlipSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลการตรวจสอบสลิปไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const purchaseOrder = await reviewQuickPoCustomerSlip(
      id,
      parsed.data,
      guard.session.userId
    );
    return NextResponse.json({ purchaseOrder });
  } catch (err) {
    const message = err instanceof Error ? err.message : "ตรวจสอบสลิปไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
