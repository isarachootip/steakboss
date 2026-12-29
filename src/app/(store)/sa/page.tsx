import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { SaPortalWorkspace } from "@/components/sa/SaPortalWorkspace";

export const dynamic = "force-dynamic";

export default async function SalesAgentPortalPage() {
  const session = await getSession();
  if (!session) {
    redirect("/account?next=/sa");
  }

  const liveUser = await db.user.findUnique({
    where: { id: session.userId },
    select: { role: true, isActive: true },
  });
  if (!liveUser || !liveUser.isActive) {
    redirect("/account?next=/sa");
  }
  if (liveUser.role !== "SALES_AGENT") {
    redirect("/account");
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
