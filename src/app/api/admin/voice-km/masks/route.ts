import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import {
  autoPrefillVoiceMenuMasks,
  listVoiceMenuMasksAdmin,
} from "@/services/voice-menu-mask.service";

export async function GET() {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const masks = await listVoiceMenuMasksAdmin();
  return NextResponse.json({ masks });
}

export async function POST() {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const result = await autoPrefillVoiceMenuMasks();
    const masks = await listVoiceMenuMasksAdmin();
    return NextResponse.json({ ...result, masks }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "สร้าง Voice Mask อัตโนมัติไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
