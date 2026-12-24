import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { listCrmCustomers } from "@/services/customer-crm.service";

export async function GET(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const dcId = resolveEffectiveDcId(guard.session, searchParams.get("dcId"));
  const customers = await listCrmCustomers(db, dcId);
  return NextResponse.json({ customers, dcId: dcId ?? null });
}
