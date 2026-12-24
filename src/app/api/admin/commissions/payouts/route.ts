import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole, resolveEffectiveDcId } from "@/lib/auth/rbac";
import { createPayoutBatchSchema } from "@/schemas/sales-agent.schema";
import {
  createPayoutBatches,
  listPayoutsForAdmin,
} from "@/services/commission.service";
import { getOrEnsureDefaultDc } from "@/services/dc-defaults.service";

export async function GET(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const dcId = resolveEffectiveDcId(guard.session, searchParams.get("dcId"));
  const payouts = await listPayoutsForAdmin(dcId);
  return NextResponse.json({ payouts });
}

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = createPayoutBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลรอบจ่ายไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  const effectiveDcId =
    resolveEffectiveDcId(guard.session, parsed.data.dcId) ??
    (await getOrEnsureDefaultDc()).id;

  try {
    const payouts = await createPayoutBatches({
      ...parsed.data,
      dcId: effectiveDcId,
    });
    return NextResponse.json({ payouts }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "สร้างรอบจ่ายค่าคอมมิชชันไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
