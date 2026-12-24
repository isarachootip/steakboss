import { NextResponse } from "next/server";
import { MANAGER_ROLES, OWNER_ROLES, requireRole } from "@/lib/auth/rbac";
import { createFactorySchema } from "@/schemas/dc-factory.schema";
import { createFactory, listFactories } from "@/services/factory.service";

export async function GET() {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const factories = await listFactories();
  return NextResponse.json({ factories });
}

export async function POST(req: Request) {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = createFactorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลโรงงานไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const factory = await createFactory(parsed.data);
    return NextResponse.json({ factory }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "เพิ่มโรงงานไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
