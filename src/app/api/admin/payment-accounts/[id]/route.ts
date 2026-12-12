import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { updatePaymentAccountSchema } from "@/schemas/payment-account.schema";
import {
  deletePaymentAccount,
  listPaymentAccounts,
  updatePaymentAccount,
} from "@/services/payment-account.service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(["OWNER"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updatePaymentAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลแก้ไขบัญชีรับเงินไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const account = await updatePaymentAccount(id, parsed.data);
    const accounts = await listPaymentAccounts();
    return NextResponse.json({ account, accounts });
  } catch (err) {
    const message = err instanceof Error ? err.message : "แก้ไขบัญชีรับเงินไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(["OWNER"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  try {
    const result = await deletePaymentAccount(id);
    const accounts = await listPaymentAccounts();
    return NextResponse.json({ ...result, accounts });
  } catch (err) {
    const message = err instanceof Error ? err.message : "ลบบัญชีรับเงินไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
