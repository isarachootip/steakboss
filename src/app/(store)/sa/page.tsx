import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { SaPortalWorkspace } from "@/components/sa/SaPortalWorkspace";

export const dynamic = "force-dynamic";

export default async function SalesAgentPortalPage() {
  const session = await getSession();
  if (!session) {
    redirect("/liff?next=/sa");
  }

  const products = await db.product.findMany({
    where: { isActive: true },
    select: {
      id: true,
      sku: true,
      name: true,
      priceBaht: true,
      wholesalePriceBaht: true,
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  return <SaPortalWorkspace products={products} />;
}
