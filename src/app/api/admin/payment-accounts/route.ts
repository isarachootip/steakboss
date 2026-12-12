import { NextResponse } from "next/server";
import { requireRole, STAFF_ROLES } from "@/lib/auth/rbac";
import { createPaymentAccountSchema } from "@/schemas/payment-account.schema";
import {
  createPaymentAccount,
  listPaymentAccounts,
} from "@/services/payment-account.service";

export async function GET() {
  const guard = await requireRole(STAFF_ROLES);
  if (!guard.ok) return guard.response;

  const accounts = await listPaymentAccounts();
  return NextResponse.json({ accounts });
}

export async function POST(req: Request) {
  const guard = await requireRole(["OWNER"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = createPaymentAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลบัญชีรับเงินไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const account = await createPaymentAccount(parsed.data);
    const accounts = await listPaymentAccounts();
    return NextResponse.json({ account, accounts }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "เพิ่มบัญชีรับเงินไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
