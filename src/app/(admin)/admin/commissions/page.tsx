import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { MANAGER_ROLES } from "@/lib/auth/rbac";
import { CommissionsManager } from "@/components/admin/CommissionsManager";

export const dynamic = "force-dynamic";

export default async function AdminCommissionsPage() {
  const session = await getSession();
  if (!session || !MANAGER_ROLES.includes(session.role)) {
    redirect("/admin");
  }

  const dcs = await db.distributionCenter.findMany({
    where: session.role === "OWNER" ? { isActive: true } : session.dcId ? { id: session.dcId } : { isActive: true },
    select: { id: true, code: true, name: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  return <CommissionsManager dcs={dcs} isOwner={session.role === "OWNER"} />;
}
