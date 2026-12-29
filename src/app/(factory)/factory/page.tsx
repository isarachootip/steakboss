import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { FactoryPortalWorkspace } from "@/components/factory/FactoryPortalWorkspace";

export const dynamic = "force-dynamic";

export default async function FactoryPortalPage() {
  const session = await getSession();
  if (!session) redirect("/admin-login");

  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      role: true,
      isActive: true,
      name: true,
      factory: { select: { id: true, name: true } },
    },
  });

  if (!user || !user.isActive || user.role !== "FACTORY" || !user.factory) {
    redirect("/admin-login");
  }

  return (
    <FactoryPortalWorkspace
      factoryName={user.factory.name}
      userName={user.name}
    />
  );
}
