import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { applyBulkPromoPriceSchema } from "@/schemas/promotion.schema";
import { applyBulkPromotionPrice } from "@/services/promotion.service";

export async function POST(req: Request): Promise<NextResponse> {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = applyBulkPromoPriceSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง";
      return NextResponse.json({ error: firstErr }, { status: 400 });
    }

    const updatedCount = await applyBulkPromotionPrice(parsed.data);

    revalidatePath("/");
    revalidatePath("/promotions");
    revalidatePath("/admin/products");
    revalidatePath("/admin/promotions");

    return NextResponse.json({ ok: true, updatedCount });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "อัปเดตราคาพิเศษไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
