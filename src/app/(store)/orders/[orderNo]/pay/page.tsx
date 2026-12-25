import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { verifyCustomerOrderAccess } from "@/domain/order";
import { getOrderPaymentDetail } from "@/services/payment.service";
import { isLineLoginConfigured } from "@/services/line-login.service";
import { PaymentPanel } from "@/components/store/PaymentPanel";

export const dynamic = "force-dynamic";

export default async function OrderPaymentPage({
  params,
}: {
  params: Promise<{ orderNo: string }>;
}) {
  const { orderNo } = await params;
  const [detail, session] = await Promise.all([
    getOrderPaymentDetail(orderNo.toUpperCase()),
    getSession(),
  ]);
  if (!detail) notFound();

  let sessionUserPhone: string | null = null;
  if (session?.userId) {
    const u = await db.user.findUnique({
      where: { id: session.userId },
      select: { phone: true },
    });
    sessionUserPhone = u?.phone ?? null;
  }

  const isOrderOwner = verifyCustomerOrderAccess({
    orderUserId: detail.order.userId,
    orderPhone: detail.order.customerPhone,
    sessionUserId: session?.userId ?? null,
    sessionUserPhone,
  });

  return (
    <div className="px-4 sm:px-6 py-10">
      <PaymentPanel
        orderNo={detail.order.orderNo}
        initialStatus={detail.order.status}
        customerName={detail.order.customerName}
        deliveryMethod={detail.order.deliveryMethod}
        paymentMethod={detail.order.paymentMethod}
        totalBaht={detail.order.totalBaht}
        promptpayId={detail.promptpayId}
        promptpayName={detail.promptpayName}
        paymentAccount={detail.paymentAccount}
        qrDataUrl={detail.qrDataUrl}
        hasLineLinked={detail.hasLineLinked}
        lineLoginEnabled={isLineLoginConfigured()}
        lineOaUrl={detail.lineOaUrl}
        isOrderOwner={isOrderOwner}
        items={detail.order.items}
      />
    </div>
  );
}
