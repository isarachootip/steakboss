import { getSession } from "@/lib/auth/session";
import { getAdminLineStatus } from "@/services/line-admin.service";
import { listPaymentAccounts } from "@/services/payment-account.service";
import { getStoreSettings, listCoupons } from "@/services/settings.service";
import { resolveLegacySqlitePath } from "@/services/sqlite-snapshot-reader.service";
import { getSystemResetSummary } from "@/services/system-reset.service";
import { SettingsManager } from "@/components/admin/SettingsManager";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const session = await getSession();
  const isOwner = session?.role === "OWNER";
  const [settings, paymentAccounts, coupons, lineStatus, resetSummary] = await Promise.all([
    getStoreSettings(),
    listPaymentAccounts(),
    listCoupons(),
    getAdminLineStatus(),
    isOwner ? getSystemResetSummary() : Promise.resolve(null),
  ]);
  const legacySqlitePath = isOwner ? resolveLegacySqlitePath() : "";
  const activeAccount = paymentAccounts.find((a) => a.isActive) ?? paymentAccounts[0];
  const syncedSettings = activeAccount
    ? {
        ...settings,
        promptpayId: activeAccount.accountNumber,
        promptpayName: activeAccount.accountName,
      }
    : settings;

  return (
    <SettingsManager
      initialSettings={syncedSettings}
      initialPaymentAccounts={paymentAccounts}
      initialCoupons={coupons}
      initialLineStatus={lineStatus}
      initialResetSummary={resetSummary}
      legacySqlitePath={legacySqlitePath}
      isOwner={isOwner}
    />
  );
}
