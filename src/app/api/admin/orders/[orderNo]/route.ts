import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  assertDcAccess,
  MANAGER_ROLES,
  requireRole,
  STAFF_ROLES,
} from "@/lib/auth/rbac";
import { adminUpdateOrderSchema, reviewSlipSchema } from "@/schemas/order.schema";
import { updateOrderByAdmin } from "@/services/order.service";
import { reviewOrderSlip } from "@/services/payment.service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ orderNo: string }> }
) {
  const guard = await requireRole(STAFF_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { orderNo } = await context.params;
    const existing = await db.order.findUnique({
      where: { orderNo },
      select: { dcId: true },
    });
    if (existing && !assertDcAccess(guard.session, existing.dcId)) {
      return NextResponse.json(
        { error: "ไม่มีสิทธิ์จัดการออเดอร์ของศูนย์กระจายสินค้าอื่น" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = adminUpdateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    if (
      guard.session.role === "PACKER" &&
      !["PACKING", "SHIPPED", "DELIVERED"].includes(parsed.data.status)
    ) {
      return NextResponse.json(
        { error: "ทีมแพ็คสามารถอัปเดตได้เฉพาะสถานะแพ็คของและจัดส่ง" },
        { status: 403 }
      );
    }

    const result = await updateOrderByAdmin(orderNo, parsed.data, guard.session.userId);
    const { warning, ...order } = result;
    return NextResponse.json({ order, warning });
  } catch (err) {
    const message = err instanceof Error ? err.message : "อัปเดตออเดอร์ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ orderNo: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { orderNo } = await context.params;
    const existing = await db.order.findUnique({
      where: { orderNo },
      select: { dcId: true },
    });
    if (existing && !assertDcAccess(guard.session, existing.dcId)) {
      return NextResponse.json(
        { error: "ไม่มีสิทธิ์ตรวจสลิปออเดอร์ของศูนย์กระจายสินค้าอื่น" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = reviewSlipSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "ข้อมูลตรวจสลิปไม่ถูกต้อง" }, { status: 400 });
    }
    const result = await reviewOrderSlip(orderNo, parsed.data, guard.session.userId);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "ตรวจสอบสลิปไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
