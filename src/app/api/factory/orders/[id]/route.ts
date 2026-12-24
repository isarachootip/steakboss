import { NextResponse } from "next/server";
import { requireFactorySession } from "@/lib/auth/rbac";
import { factoryUpdatePoSchema } from "@/schemas/dc-factory.schema";
import { updatePurchaseOrderByFactory } from "@/services/factory-portal.service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireFactorySession();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = factoryUpdatePoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลอัปเดตใบ PO ไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const order = await updatePurchaseOrderByFactory({
      poId: id,
      factoryId: guard.session.factoryId!,
      actorId: guard.session.userId,
      actorName: guard.session.name,
      input: parsed.data,
    });
    return NextResponse.json({ order });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "อัปเดตใบสั่งผลิตไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
