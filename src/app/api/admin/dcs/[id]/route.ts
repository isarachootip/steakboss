import { NextResponse } from "next/server";
import { OWNER_ROLES, requireRole } from "@/lib/auth/rbac";
import { updateDcSchema } from "@/schemas/dc-factory.schema";
import { updateDistributionCenter } from "@/services/dc.service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateDcSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const dc = await updateDistributionCenter(id, parsed.data);
    return NextResponse.json({ dc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "อัปเดตศูนย์กระจายสินค้าไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
