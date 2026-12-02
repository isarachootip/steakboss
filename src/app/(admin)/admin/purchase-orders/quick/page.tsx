import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession, type UserRole } from "@/lib/auth/session";
import type { PoProductOption } from "@/components/admin/po-ui-helpers";
import { QuickPoWorkspace } from "@/components/admin/QuickPoWorkspace";

export const dynamic = "force-dynamic";

export default async function AdminQuickPurchaseOrderPage() {
  const session = await getSession();
  const liveUser = session
    ? await db.user.findUnique({
        where: { id: session.userId },
        select: { role: true },
      })
    : null;
  const role = (liveUser?.role ?? "PACKER") as UserRole;
  const canManage = role === "OWNER" || role === "ADMIN";
  if (!canManage) {
    redirect("/admin/purchase-orders");
  }

  const rawProducts = await db.product.findMany({
    where: { isBundle: false },
    select: {
      id: true,
      sku: true,
      name: true,
      stockQty: true,
      packSize: true,
      costBaht: true,
      wholesalePriceBaht: true,
      category: { select: { id: true, name: true, sortOrder: true } },
    },
    orderBy: [{ sku: "asc" }],
  });

  const productOptions: PoProductOption[] = rawProducts.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    stockQty: p.stockQty,
    packSize: p.packSize,
    costBaht: p.costBaht,
    wholesalePriceBaht: p.wholesalePriceBaht,
    categoryId: p.category.id,
    categoryName: p.category.name,
    categorySortOrder: p.category.sortOrder,
  }));

  return <QuickPoWorkspace productOptions={productOptions} />;
}
