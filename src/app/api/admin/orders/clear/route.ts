import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { OWNER_ROLES, requireRole } from "@/lib/auth/rbac";
import { clearOrdersRequestSchema } from "@/schemas/clear-orders.schema";
import { clearAllOrders, getClearOrdersSummary } from "@/services/order-clear.service";

const PATHS_TO_REVALIDATE = [
  "/admin",
  "/admin/orders",
  "/admin/reports",
  "/admin/customers",
];

export async function GET() {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const summary = await getClearOrdersSummary();
  return NextResponse.json({ summary });
}

export async function POST(req: Request) {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const body: unknown = await req.json().catch(() => null);
  const parsed = clearOrdersRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "ข้อมูลยืนยันไม่ถูกต้อง";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const result = await clearAllOrders();

  for (const p of PATHS_TO_REVALIDATE) {
    revalidatePath(p);
  }

  const summary = await getClearOrdersSummary();
  return NextResponse.json({ ok: true, result, summary });
}
