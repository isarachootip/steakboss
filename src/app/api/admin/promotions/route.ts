import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { upsertPromotionSchema } from "@/schemas/promotion.schema";
import { createPromotion, listAllPromotions } from "@/services/promotion.service";

export async function GET(): Promise<NextResponse> {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const promotions = await listAllPromotions();
    return NextResponse.json({ promotions });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "โหลดรายการโปรโมชันไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request): Promise<NextResponse> {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body: unknown = await req.json().catch(() => null);
    const parsed = upsertPromotionSchema.safeParse(body);
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message ?? "ข้อมูลแคมเปญไม่ถูกต้อง";
      return NextResponse.json({ error: firstErr }, { status: 400 });
    }

    const created = await createPromotion(parsed.data);
    revalidatePath("/");
    revalidatePath("/promotions");
    revalidatePath("/admin/promotions");
    return NextResponse.json({ promotion: created }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "สร้างแคมเปญไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
