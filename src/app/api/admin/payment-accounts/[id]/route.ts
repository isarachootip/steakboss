import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  assertDcAccess,
  MANAGER_ROLES,
  requireRole,
  resolveEffectiveDcId,
} from "@/lib/auth/rbac";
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
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const existing = await db.paymentAccount.findUnique({
    where: { id },
    select: { dcId: true },
  });
  if (existing && !assertDcAccess(guard.session, existing.dcId)) {
    return NextResponse.json(
      { error: "ไม่มีสิทธิ์แก้ไขบัญชีรับเงินของศูนย์กระจายสินค้าอื่น" },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = updatePaymentAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลแก้ไขบัญชีรับเงินไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const nextPayload =
      guard.session.role === "OWNER"
        ? parsed.data
        : { ...parsed.data, dcId: guard.session.dcId ?? undefined };
    const account = await updatePaymentAccount(id, nextPayload);
    const listDcId = resolveEffectiveDcId(guard.session, null);
    const accounts = await listPaymentAccounts(db, listDcId, { fallbackGlobal: false });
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
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const existing = await db.paymentAccount.findUnique({
    where: { id },
    select: { dcId: true },
  });
  if (existing && !assertDcAccess(guard.session, existing.dcId)) {
    return NextResponse.json(
      { error: "ไม่มีสิทธิ์ลบบัญชีรับเงินของศูนย์กระจายสินค้าอื่น" },
      { status: 403 }
    );
  }

  try {
    const result = await deletePaymentAccount(id);
    const listDcId = resolveEffectiveDcId(guard.session, null);
    const accounts = await listPaymentAccounts(db, listDcId, { fallbackGlobal: false });
    return NextResponse.json({ ...result, accounts });
  } catch (err) {
    const message = err instanceof Error ? err.message : "ลบบัญชีรับเงินไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
