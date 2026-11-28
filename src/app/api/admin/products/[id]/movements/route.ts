import { NextResponse } from "next/server";
import { requireRole, STAFF_ROLES } from "@/lib/auth/rbac";
import { stockMovementQuerySchema } from "@/schemas/product.schema";
import { getProductStockMovements } from "@/services/stock-movement.service";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(STAFF_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const parsed = stockMovementQuerySchema.safeParse({
      direction: url.searchParams.get("direction") ?? undefined,
      source: url.searchParams.get("source") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "พารามิเตอร์ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const data = await getProductStockMovements({
      productId: id,
      direction: parsed.data.direction,
      source: parsed.data.source,
      limit: parsed.data.limit,
    });
    return NextResponse.json(data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "ไม่สามารถดึงประวัติความเคลื่อนไหวสต็อกได้";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
