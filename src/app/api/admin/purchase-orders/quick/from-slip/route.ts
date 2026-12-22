import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { createQuickPoFromSlipSchema } from "@/schemas/quick-po-from-slip.schema";
import { createQuickPoFromSlip } from "@/services/quick-po-from-slip.service";

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body: unknown = await req.json();
    const parsed = createQuickPoFromSlipSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลการเปิด PO เข้าสต็อกไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const purchaseOrder = await createQuickPoFromSlip(parsed.data, {
      userId: guard.session.userId,
      name: `${guard.session.name} (นำเข้าใบ Order)`,
    });
    return NextResponse.json({ purchaseOrder }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "เปิด PO เข้าสต็อกจากใบ Order ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
