import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getSupplierPricingPortalData } from "@/services/quick-po-supplier-portal.service";
import { LineLoginGateCard } from "@/components/po/LineLoginGateCard";
import { SupplierPricingPortal } from "@/components/po/SupplierPricingPortal";

export const dynamic = "force-dynamic";

export default async function SupplierPricingPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lineError?: string }>;
}) {
  const [{ token }, sp, session] = await Promise.all([params, searchParams, getSession()]);

  if (!session) {
    return (
      <LineLoginGateCard
        title="กรอกราคาใบสั่งซื้อ (SteakBoss)"
        description="กรุณาเข้าสู่ระบบด้วยบัญชี LINE ของท่านเพื่อเปิดดูรายการสินค้าและกรอกราคาเสนอขาย"
        nextPath={`/po/price/${token}`}
        lineError={sp.lineError}
      />
    );
  }

  const portalData = await getSupplierPricingPortalData(token);
  if (!portalData) notFound();

  return (
    <SupplierPricingPortal
      token={token}
      initialData={portalData}
      actorName={session.name}
    />
  );
}
