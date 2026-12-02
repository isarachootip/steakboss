import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { createQuickDraftProductSchema } from "@/schemas/product.schema";
import {
  createQuickDraftProduct,
  DuplicateDraftProductError,
} from "@/services/quick-draft-product.service";

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body: unknown = await req.json();
    const parsed = createQuickDraftProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลสินค้าไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const product = await createQuickDraftProduct(parsed.data);
    revalidatePath("/admin/products");
    revalidatePath("/admin/purchase-orders/quick");
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    if (err instanceof DuplicateDraftProductError) {
      return NextResponse.json(
        { error: err.message, existingProduct: err.existingProduct },
        { status: 409 }
      );
    }
    const message = err instanceof Error ? err.message : "สร้างสินค้า Draft ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
