import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import {
  updateCrmCustomer,
  updateCrmCustomerSchema,
} from "@/services/customer-crm.service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = updateCrmCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลลูกค้าไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const dcScope = resolveEffectiveDcId(guard.session, null);
    const customer = await updateCrmCustomer(id, parsed.data, dcScope);
    return NextResponse.json({ customer });
  } catch (err) {
    const message = err instanceof Error ? err.message : "อัปเดตข้อมูลลูกค้าไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
