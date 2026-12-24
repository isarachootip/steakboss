import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  MANAGER_ROLES,
  requireRole,
  resolveEffectiveDcId,
  STAFF_ROLES,
} from "@/lib/auth/rbac";
import { createPaymentAccountSchema } from "@/schemas/payment-account.schema";
import {
  createPaymentAccount,
  listPaymentAccounts,
} from "@/services/payment-account.service";

export async function GET(req: Request) {
  const guard = await requireRole(STAFF_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const dcId = resolveEffectiveDcId(guard.session, searchParams.get("dcId"));
  const accounts = await listPaymentAccounts(db, dcId, { fallbackGlobal: false });
  return NextResponse.json({ accounts, dcId: dcId ?? null });
}

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = createPaymentAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลบัญชีรับเงินไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  const effectiveDcId = resolveEffectiveDcId(guard.session, parsed.data.dcId);
  if (guard.session.role !== "OWNER" && !effectiveDcId) {
    return NextResponse.json(
      { error: "บัญชีผู้ดูแลยังไม่ได้ผูกกับศูนย์กระจายสินค้า" },
      { status: 403 }
    );
  }

  try {
    const account = await createPaymentAccount({
      ...parsed.data,
      dcId: effectiveDcId ?? null,
    });
    const listDcId = resolveEffectiveDcId(guard.session, null);
    const accounts = await listPaymentAccounts(db, listDcId, { fallbackGlobal: false });
    return NextResponse.json({ account, accounts }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "เพิ่มบัญชีรับเงินไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
