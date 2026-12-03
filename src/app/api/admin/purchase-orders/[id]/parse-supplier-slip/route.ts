import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { parseSupplierSlipSchema } from "@/schemas/supplier-slip-import.schema";
import { parseSupplierSlipForPo } from "@/services/supplier-slip-import.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = parseSupplierSlipSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลรูปภาพไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const result = await parseSupplierSlipForPo(id, parsed.data.imageBase64);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "อ่านเอกสารสลิป Order ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
