import { getSession } from "@/lib/auth/session";
import { getAdminLineStatus } from "@/services/line-admin.service";
import { getStoreSettings, listCoupons } from "@/services/settings.service";
import { resolveLegacySqlitePath } from "@/services/sqlite-snapshot-reader.service";
import { getSystemResetSummary } from "@/services/system-reset.service";
import { SettingsManager } from "@/components/admin/SettingsManager";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const session = await getSession();
  const isOwner = session?.role === "OWNER";
  const [settings, coupons, lineStatus, resetSummary] = await Promise.all([
    getStoreSettings(),
    listCoupons(),
    getAdminLineStatus(),
    isOwner ? getSystemResetSummary() : Promise.resolve(null),
  ]);
  const legacySqlitePath = isOwner ? resolveLegacySqlitePath() : "";

  return (
    <SettingsManager
      initialSettings={settings}
      initialCoupons={coupons}
      initialLineStatus={lineStatus}
      initialResetSummary={resetSummary}
      legacySqlitePath={legacySqlitePath}
      isOwner={isOwner}
    />
  );
}
