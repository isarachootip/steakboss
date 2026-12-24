import { NextResponse } from "next/server";
import { OWNER_ROLES, requireRole } from "@/lib/auth/rbac";
import { updateFactorySchema } from "@/schemas/dc-factory.schema";
import { updateFactory } from "@/services/factory.service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateFactorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลโรงงานไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const factory = await updateFactory(id, parsed.data);
    return NextResponse.json({ factory });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "อัปเดตโรงงานไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
