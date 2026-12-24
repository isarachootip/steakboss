import { NextResponse } from "next/server";
import { MANAGER_ROLES, OWNER_ROLES, requireRole } from "@/lib/auth/rbac";
import { createDcSchema } from "@/schemas/dc-factory.schema";
import {
  createDistributionCenter,
  listDistributionCenters,
} from "@/services/dc.service";

export async function GET() {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const dcs = await listDistributionCenters();
  const filtered =
    guard.session.role === "OWNER"
      ? dcs
      : dcs.filter((d) => d.id === guard.session.dcId);
  return NextResponse.json({ dcs: filtered });
}

export async function POST(req: Request) {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = createDcSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูล DC ไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const dc = await createDistributionCenter(parsed.data);
    return NextResponse.json({ dc }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "สร้างศูนย์กระจายสินค้าไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
