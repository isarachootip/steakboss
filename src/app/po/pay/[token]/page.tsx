import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getCustomerPaymentPortalData } from "@/services/quick-po-customer-portal.service";
import { LineLoginGateCard } from "@/components/po/LineLoginGateCard";
import { CustomerPaymentPortal } from "@/components/po/CustomerPaymentPortal";

export const dynamic = "force-dynamic";

export default async function CustomerPaymentPage({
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
        title="ตรวจสอบรายการและชำระเงิน"
        description="กรุณาเข้าสู่ระบบด้วยบัญชี LINE ของท่านเพื่อดูสรุปรายการสินค้าและสแกน QR ชำระเงิน"
        nextPath={`/po/pay/${token}`}
        lineError={sp.lineError}
      />
    );
  }

  const portalData = await getCustomerPaymentPortalData(token);
  if (!portalData) notFound();

  return (
    <CustomerPaymentPortal
      token={token}
      initialData={portalData}
      actorName={session.name}
    />
  );
}
