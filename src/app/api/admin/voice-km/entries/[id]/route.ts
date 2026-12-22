import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { patchVoiceKmEntrySchema } from "@/schemas/voice-km.schema";
import {
  deleteVoiceKmEntry,
  updateVoiceKmEntry,
} from "@/services/voice-km.service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = patchVoiceKmEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลอัปเดตไม่ถูกต้อง" },
        { status: 400 }
      );
    }
    const entry = await updateVoiceKmEntry(id, parsed.data);
    return NextResponse.json({ entry }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "อัปเดตรายการ Voice KM ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    await deleteVoiceKmEntry(id);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "ลบรายการ Voice KM ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
