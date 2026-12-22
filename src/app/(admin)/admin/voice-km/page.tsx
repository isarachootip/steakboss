import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession, type UserRole } from "@/lib/auth/session";
import { MANAGER_ROLES } from "@/lib/auth/rbac";
import { listPublishedGuides } from "@/services/content.service";
import { listActivePromotions } from "@/services/promotion.service";
import { listVoiceKmAdmin } from "@/services/voice-km.service";
import { listVoiceMenuMasksAdmin } from "@/services/voice-menu-mask.service";
import { VoiceKmWorkspace } from "@/components/admin/VoiceKmWorkspace";

export const dynamic = "force-dynamic";

export default async function AdminVoiceKmPage() {
  const session = await getSession();
  if (!session) redirect("/admin-login");

  const live = await db.user.findUnique({
    where: { id: session.userId },
    select: { role: true, isActive: true },
  });
  if (!live || !live.isActive || !MANAGER_ROLES.includes(live.role as UserRole)) {
    redirect("/admin");
  }

  const [masks, entries, publishedGuides, activePromotions] = await Promise.all([
    listVoiceMenuMasksAdmin(),
    listVoiceKmAdmin(),
    listPublishedGuides(),
    listActivePromotions().catch(() => []),
  ]);

  return (
    <VoiceKmWorkspace
      initialMasks={masks}
      initialEntries={entries}
      publishedGuidesCount={publishedGuides.length}
      activePromotionsCount={activePromotions.length}
    />
  );
}
