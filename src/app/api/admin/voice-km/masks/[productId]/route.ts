import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { upsertVoiceMenuMaskSchema } from "@/schemas/voice-km.schema";
import { upsertVoiceMenuMask } from "@/services/voice-menu-mask.service";

export async function PUT(
  req: Request,
  context: { params: Promise<{ productId: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { productId } = await context.params;
    const body: unknown = await req.json();
    const parsed = upsertVoiceMenuMaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูล Voice Mask ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const mask = await upsertVoiceMenuMask(productId, parsed.data);
    return NextResponse.json({ mask }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "บันทึก Voice Mask ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
