import { normalizeSlipVerifyMode, resolveSlipVerifyEngine } from "@/domain/slip-verifier";
import { getSession } from "@/lib/auth/session";
import { getAdminLineStatus } from "@/services/line-admin.service";
import { listPaymentAccounts } from "@/services/payment-account.service";
import { getStoreSettings, listCoupons } from "@/services/settings.service";
import { resolveLegacySqlitePath } from "@/services/sqlite-snapshot-reader.service";
import { getSystemResetSummary } from "@/services/system-reset.service";
import { SettingsManager } from "@/components/admin/SettingsManager";
import type { SlipEngineStatusInfo } from "@/components/admin/SlipVerifySettingsCard";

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
  const slipVerifyMode = normalizeSlipVerifyMode(settings.slipVerifyMode);
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasExternalApi = Boolean(
    process.env.SLIP_VERIFY_API_URL?.trim() && process.env.SLIP_VERIFY_API_KEY?.trim()
  );
  const envProvider = (process.env.SLIP_VERIFY_PROVIDER || "").trim().toLowerCase();
  const slipEngineInfo: SlipEngineStatusInfo = {
    activeEngine: resolveSlipVerifyEngine({
      mode: slipVerifyMode,
      envProvider,
      hasGeminiKey,
      hasExternalApi,
    }),
    hasGeminiKey,
    geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest",
    hasExternalApi,
    envProvider,
  };
  const syncedSettings = activeAccount
    ? {
        ...settings,
        slipVerifyMode,
        promptpayId: activeAccount.accountNumber,
        promptpayName: activeAccount.accountName,
      }
    : { ...settings, slipVerifyMode };

  return (
    <SettingsManager
      initialSettings={syncedSettings}
      initialPaymentAccounts={paymentAccounts}
      initialCoupons={coupons}
      initialLineStatus={lineStatus}
      initialResetSummary={resetSummary}
      slipEngineInfo={slipEngineInfo}
      legacySqlitePath={legacySqlitePath}
      isOwner={isOwner}
    />
  );
}
