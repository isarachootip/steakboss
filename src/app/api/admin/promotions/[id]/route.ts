import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { upsertPromotionSchema } from "@/schemas/promotion.schema";
import { getPromotionById, updatePromotion } from "@/services/promotion.service";
import { archivePromotion } from "@/services/promotion-lifecycle.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: Request, context: RouteContext): Promise<NextResponse> {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const promotion = await getPromotionById(id);
    if (!promotion) {
      return NextResponse.json({ error: "ไม่พบแคมเปญนี้" }, { status: 404 });
    }
    return NextResponse.json({ promotion });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "โหลดแคมเปญไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: Request, context: RouteContext): Promise<NextResponse> {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const body: unknown = await req.json().catch(() => null);
    const parsed = upsertPromotionSchema.safeParse(body);
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message ?? "ข้อมูลแคมเปญไม่ถูกต้อง";
      return NextResponse.json({ error: firstErr }, { status: 400 });
    }

    const updated = await updatePromotion(id, parsed.data);
    revalidatePath("/");
    revalidatePath("/promotions");
    revalidatePath(`/promotions/${id}`);
    revalidatePath("/admin/promotions");
    return NextResponse.json({ promotion: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "บันทึกแคมเปญไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_req: Request, context: RouteContext): Promise<NextResponse> {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const archived = await archivePromotion(id);
    if (!archived) {
      return NextResponse.json({ error: "ไม่พบแคมเปญนี้" }, { status: 404 });
    }
    revalidatePath("/");
    revalidatePath("/promotions");
    revalidatePath(`/promotions/${id}`);
    revalidatePath("/admin/promotions");
    return NextResponse.json({ ok: true, promotion: archived });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "ย้ายแคมเปญไปประวัติไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
