import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { assertDcAccess, MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { submitSlipSchema } from "@/schemas/order.schema";
import { submitOrderSlip } from "@/services/payment.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ orderNo: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { orderNo } = await context.params;
    const cleanNo = orderNo.trim().toUpperCase();
    const existing = await db.order.findUnique({
      where: { orderNo: cleanNo },
      select: { dcId: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบคำสั่งซื้อนี้" }, { status: 404 });
    }
    if (!assertDcAccess(guard.session, existing.dcId)) {
      return NextResponse.json(
        { error: "ไม่มีสิทธิ์จัดการออเดอร์ของศูนย์กระจายสินค้าอื่น" },
        { status: 403 }
      );
    }

    const body: unknown = await req.json().catch(() => null);
    const parsed = submitSlipSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลสลิปไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const result = await submitOrderSlip(cleanNo, parsed.data, {
      submittedByAdminId: guard.session.userId,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "แนบสลิปไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
