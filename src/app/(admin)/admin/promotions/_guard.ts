import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession, type UserRole } from "@/lib/auth/session";
import { MANAGER_ROLES } from "@/lib/auth/rbac";

export async function requireAdminPromotionPageAccess() {
  const session = await getSession();
  if (!session) redirect("/admin-login");

  const live = await db.user.findUnique({
    where: { id: session.userId },
    select: { role: true, isActive: true },
  });
  if (!live || !live.isActive || !MANAGER_ROLES.includes(live.role as UserRole)) {
    redirect("/admin");
  }
}
