import { db } from "@/lib/db";
import { getSession, type UserRole } from "@/lib/auth/session";
import { resolveEffectiveDcId } from "@/lib/auth/rbac";
import { listPurchaseOrders } from "@/services/purchase-order.service";
import { listDistributionCenters } from "@/services/dc.service";
import { listFactories } from "@/services/factory.service";
import { PurchaseOrdersManager } from "@/components/admin/PurchaseOrdersManager";
import type { PoProductOption } from "@/components/admin/po-ui-helpers";

export const dynamic = "force-dynamic";

export default async function AdminPurchaseOrdersPage() {
  const session = await getSession();
  const liveUser = session
    ? await db.user.findUnique({
        where: { id: session.userId },
        select: { role: true, dcId: true },
      })
    : null;
  const role = (liveUser?.role ?? "PACKER") as UserRole;
  const includeCost = role !== "PACKER";
  const canManage = role === "OWNER" || role === "ADMIN";
  const dcScope = resolveEffectiveDcId({ role, dcId: liveUser?.dcId ?? null }, null);

  const [purchaseOrders, rawProducts, factories, dcs] = await Promise.all([
    listPurchaseOrders({ includeCost, dcId: dcScope }),
    canManage
      ? db.product.findMany({
          where: { isBundle: false },
          select: {
            id: true,
            sku: true,
            name: true,
            stockQty: true,
            costBaht: true,
            category: { select: { id: true, name: true, sortOrder: true } },
          },
          orderBy: [{ sku: "asc" }],
        })
      : Promise.resolve([]),
    canManage ? listFactories() : Promise.resolve([]),
    role === "OWNER" ? listDistributionCenters() : Promise.resolve([]),
  ]);

  const productOptions: PoProductOption[] = rawProducts.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    stockQty: p.stockQty,
    categoryId: p.category.id,
    categoryName: p.category.name,
    categorySortOrder: p.category.sortOrder,
    ...(includeCost ? { costBaht: p.costBaht } : {}),
  }));

  return (
    <PurchaseOrdersManager
      initialOrders={purchaseOrders}
      productOptions={productOptions}
      factories={factories.map((f) => ({ id: f.id, code: f.code, name: f.name }))}
      dcs={dcs.map((d) => ({ id: d.id, code: d.code, name: d.name }))}
      includeCost={includeCost}
      canManage={canManage}
    />
  );
}
