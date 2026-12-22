import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { upsertVoiceKmEntrySchema } from "@/schemas/voice-km.schema";
import {
  createVoiceKmEntry,
  listVoiceKmAdmin,
  seedStarterVoiceKmEntries,
} from "@/services/voice-km.service";

export async function GET() {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const entries = await listVoiceKmAdmin();
  return NextResponse.json({ entries });
}

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body: unknown = await req.json();
    const parsed = upsertVoiceKmEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูล Voice KM ไม่ถูกต้อง" },
        { status: 400 }
      );
    }
    const entry = await createVoiceKmEntry(parsed.data);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "สร้างรายการ Voice KM ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT() {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const result = await seedStarterVoiceKmEntries();
    const entries = await listVoiceKmAdmin();
    return NextResponse.json({ ...result, entries }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "โหลด FAQ เริ่มต้นไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
