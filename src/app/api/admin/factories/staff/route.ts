import { NextResponse } from "next/server";
import { OWNER_ROLES, requireRole } from "@/lib/auth/rbac";
import { createFactoryStaffSchema } from "@/schemas/dc-factory.schema";
import { createFactoryStaffAccount } from "@/services/factory.service";

export async function POST(req: Request) {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = createFactoryStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลบัญชีโรงงานไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const staff = await createFactoryStaffAccount(parsed.data);
    return NextResponse.json({ staff }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "สร้างบัญชีโรงงานไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
