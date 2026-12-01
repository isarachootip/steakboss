import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { adminApprovePricingSchema } from "@/schemas/quick-po.schema";
import { approveQuickPoPricing } from "@/services/quick-po.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = adminApprovePricingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลราคาขายไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const purchaseOrder = await approveQuickPoPricing(
      id,
      parsed.data,
      guard.session.userId
    );
    return NextResponse.json({ purchaseOrder });
  } catch (err) {
    const message = err instanceof Error ? err.message : "อนุมัติราคาไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
