import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { restorePromotion } from "@/services/promotion-lifecycle.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_req: Request, context: RouteContext): Promise<NextResponse> {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const restored = await restorePromotion(id);
    if (!restored) {
      return NextResponse.json({ error: "ไม่พบแคมเปญนี้" }, { status: 404 });
    }
    revalidatePath("/");
    revalidatePath("/promotions");
    revalidatePath(`/promotions/${id}`);
    revalidatePath("/admin/promotions");
    return NextResponse.json({ ok: true, promotion: restored });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "กู้คืนแคมเปญไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
