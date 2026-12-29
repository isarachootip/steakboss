import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import {
  createCrmCustomer,
  createCrmCustomerSchema,
  listCrmCustomers,
} from "@/services/customer-crm.service";

export async function GET(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const dcId = resolveEffectiveDcId(guard.session, searchParams.get("dcId"));
  const customers = await listCrmCustomers(db, dcId);
  return NextResponse.json({ customers, dcId: dcId ?? null });
}

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = createCrmCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลลูกค้าไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  const dcScope = resolveEffectiveDcId(guard.session, null);
  try {
    const customer = await createCrmCustomer(parsed.data, dcScope);
    return NextResponse.json({ customer }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "เพิ่มบัญชีลูกค้าไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
