import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { importSupplierSlipSchema } from "@/schemas/supplier-slip-import.schema";
import { importSupplierSlipPricingForPo } from "@/services/supplier-slip-import.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = importSupplierSlipSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลการนำเข้าราคาไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const purchaseOrder = await importSupplierSlipPricingForPo(id, parsed.data, {
      userId: guard.session.userId,
      name: `${guard.session.name} (นำเข้าสลิป Order)`,
    });
    return NextResponse.json({ purchaseOrder });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "นำเข้าราคาจากสลิป Order ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
