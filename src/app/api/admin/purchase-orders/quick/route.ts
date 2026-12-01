import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { createQuickPoSchema } from "@/schemas/quick-po.schema";
import { createQuickPurchaseOrder } from "@/services/quick-po.service";

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body: unknown = await req.json();
    const parsed = createQuickPoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูล Quick PO ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const purchaseOrder = await createQuickPurchaseOrder(
      parsed.data,
      guard.session.userId
    );
    return NextResponse.json({ purchaseOrder }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "สร้าง Quick PO ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
