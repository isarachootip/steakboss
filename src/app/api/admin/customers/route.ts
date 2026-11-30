import { NextResponse } from "next/server";
import { requireRole, MANAGER_ROLES } from "@/lib/auth/rbac";
import { listCrmCustomers } from "@/services/customer-crm.service";

export async function GET() {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const customers = await listCrmCustomers();
  return NextResponse.json({ customers });
}
