import { db } from "@/lib/db";
import {
  generateOrderNo,
  isPaymentMethodAllowedForChannel,
  normalizePhone,
  type OrderStatus,
} from "@/domain/order";
import { saveDefaultCustomerAddressInTx } from "./customer-address.service";
import { createOrderCommissionInTx } from "./commission.service";
import {
  bindAttributedCustomerInTx,
  resolveOrderAttribution,
} from "./order-attribution.service";
import { notifyOrderStatus } from "./order-lifecycle.service";
import { quoteCart } from "./quote.service";
import type { z } from "zod";
import type { checkoutRequestSchema } from "@/schemas/order.schema";

export { quoteCart } from "./quote.service";
export {
  lookupOrderForAuthenticatedUser,
  lookupOrderForTracking,
  updateOrderByAdmin,
} from "./order-admin.service";

export async function createOrder(
  input: z.infer<typeof checkoutRequestSchema>,
  userId?: string,
  userRole?: string,
  options?: { orderedByAgentId?: string; dcId?: string }
) {
  const phone = normalizePhone(input.customerPhone);
  if (phone.length < 9) throw new Error("กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง");
  if (!isPaymentMethodAllowedForChannel(input.channel, input.paymentMethod)) {
    throw new Error(
      "ร้านรองรับเฉพาะการโอนชำระผ่าน QR พร้อมเพย์และตรวจสอบสลิปก่อนยืนยันเท่านั้น (ไม่มีบริการเก็บเงินปลายทาง)"
    );
  }
  if (input.deliveryMethod === "COLD_CHAIN" && !input.addressText.trim()) {
    throw new Error("กรุณากรอกที่อยู่สำหรับจัดส่งรถเย็น");
  }

  let effectiveRole = userRole;
  let canBuyWholesale = false;
  if (userId) {
    const u = await db.user.findUnique({
      where: { id: userId },
      select: { role: true, canBuyWholesale: true },
    });
    if (!effectiveRole) effectiveRole = u?.role;
    canBuyWholesale = Boolean(u?.canBuyWholesale);
  }

  const isWholesaleApproved = effectiveRole === "WHOLESALE" || canBuyWholesale;
  const quoted = await quoteCart(input, { isWholesaleRole: isWholesaleApproved });
  if (quoted.shippingBaht === null || quoted.totalBaht === null || !quoted.zone) {
    throw new Error("กรุณากรอกรหัสไปรษณีย์ 5 หลักให้ถูกต้อง");
  }
  if (input.couponCode.trim() && !quoted.couponApplied) {
    throw new Error(quoted.couponError || "โค้ดส่วนลดไม่สามารถใช้งานได้");
  }

  const attribution = await resolveOrderAttribution({
    customerUserId: options?.orderedByAgentId ? undefined : userId,
    customerPhone: phone,
    orderedByAgentId: options?.orderedByAgentId,
    preferredDcId: options?.dcId,
    saOrderCommissionPct: quoted.settings.saOrderCommissionPct,
    saSelfOrderCommissionPct: quoted.settings.saSelfOrderCommissionPct,
  });

  const orderNo = generateOrderNo();
  const initialStatus: OrderStatus = "PENDING_PAYMENT";
  const expiresAt = new Date(Date.now() + quoted.settings.unpaidExpireHours * 3600_000);

  const order = await db.$transaction(async (tx) => {
    if (quoted.couponApplied) {
      await tx.coupon.update({
        where: { code: quoted.couponApplied },
        data: { usedCount: { increment: 1 } },
      });
    }

    if (userId && !options?.orderedByAgentId) {
      const phoneOwner = await tx.user.findUnique({ where: { phone }, select: { id: true } });
      await tx.user.update({
        where: { id: userId },
        data: {
          name: input.customerName,
          ...(phoneOwner && phoneOwner.id !== userId ? {} : { phone }),
        },
      });
      if (input.deliveryMethod === "COLD_CHAIN") {
        await saveDefaultCustomerAddressInTx(tx, {
          userId,
          recipientName: input.customerName,
          phone,
          addressLine: input.addressText,
          postalCode: input.postalCode,
        });
      }
    }

    await bindAttributedCustomerInTx(tx, attribution);

    const created = await tx.order.create({
      data: {
        orderNo,
        userId: options?.orderedByAgentId ? null : (userId ?? null),
        dcId: attribution.dcId,
        attributedAgentId: attribution.attributedAgentId,
        orderedByAgentId: attribution.orderedByAgentId,
        commissionRatePct: attribution.commissionRatePct,
        channel: input.channel,
        status: initialStatus,
        pricingTier: quoted.pricingTier,
        customerName: input.customerName,
        customerPhone: phone,
        customerEmail: input.customerEmail || "",
        deliveryMethod: input.deliveryMethod,
        shippingZone: quoted.zone!,
        postalCode: input.deliveryMethod === "FACTORY_PICKUP" ? "" : input.postalCode,
        addressText: input.deliveryMethod === "FACTORY_PICKUP" ? "" : input.addressText,
        note: input.note,
        subtotalBaht: quoted.subtotalBaht,
        discountBaht: quoted.discountBaht,
        shippingBaht: quoted.shippingBaht!,
        codFeeBaht: 0,
        totalBaht: quoted.totalBaht!,
        couponCode: quoted.couponApplied,
        paymentMethod: "PROMPTPAY",
        stockDeducted: false,
        expiresAt,
        items: {
          create: quoted.resolvedLines.map((l) => ({
            productId: l.product.id,
            productName: l.product.name,
            appliedTier: l.appliedTier,
            unitPriceBaht: l.unitPriceBaht,
            unitCostBaht: l.product.costBaht,
            quantity: l.quantity,
            lineTotalBaht: l.lineTotal,
          })),
        },
        events: {
          create: {
            status: initialStatus,
            note: attribution.orderedByAgentId
              ? "ตัวแทนขาย (SA) สร้างออเดอร์แทนลูกค้า · รอโอนชำระผ่าน QR พร้อมเพย์"
              : "รอโอนชำระผ่าน QR พร้อมเพย์และตรวจสอบสลิป",
            actorId: userId ?? null,
          },
        },
      },
      include: { items: true, events: true },
    });

    if (attribution.attributedAgentId) {
      await createOrderCommissionInTx(tx, {
        orderId: created.id,
        dcId: attribution.dcId,
        attributedAgentId: attribution.attributedAgentId,
        orderedByAgentId: attribution.orderedByAgentId,
        subtotalBaht: created.subtotalBaht,
        discountBaht: created.discountBaht,
        saOrderRatePct: quoted.settings.saOrderCommissionPct,
        customerSelfRatePct: quoted.settings.saSelfOrderCommissionPct,
      });
    }

    return created;
  });

  await notifyOrderStatus(order.orderNo, initialStatus);
  return { ...order, autoPurchaseOrder: null as { id: string; poNo: string } | null };
}
