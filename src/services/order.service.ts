import { db } from "@/lib/db";
import { computeStockShortages, expandStockDeductions } from "@/domain/inventory";
import {
  generateOrderNo,
  isPaymentMethodAllowedForChannel,
  normalizePhone,
  type OrderStatus,
} from "@/domain/order";
import { saveDefaultCustomerAddressInTx } from "./customer-address.service";
import { notifyOrderStatus } from "./order-lifecycle.service";
import { createAutoPurchaseOrderInTx } from "./purchase-order-approval.service";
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
  userRole?: string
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
  if (!effectiveRole && userId) {
    const u = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
    effectiveRole = u?.role;
  }

  const quoted = await quoteCart(input, { isWholesaleRole: effectiveRole === "WHOLESALE" });
  if (quoted.shippingBaht === null || quoted.totalBaht === null || !quoted.zone) {
    throw new Error("กรุณากรอกรหัสไปรษณีย์ 5 หลักให้ถูกต้อง");
  }
  if (input.couponCode.trim() && !quoted.couponApplied) {
    throw new Error(quoted.couponError || "โค้ดส่วนลดไม่สามารถใช้งานได้");
  }

  const deductions = expandStockDeductions(
    quoted.resolvedLines.map((l) => ({
      quantity: l.quantity,
      product: {
        id: l.product.id,
        isBundle: l.product.isBundle,
        isActive: l.product.isActive,
        stockQty: l.product.stockQty,
        components: l.product.bundleComponents.map((b) => ({
          childProductId: b.childProductId,
          quantity: b.quantity,
          childStockQty: b.child.stockQty,
          childPriceBaht: b.child.priceBaht,
          childIsActive: b.child.isActive,
        })),
      },
    }))
  );

  const orderNo = generateOrderNo();

  const { order, autoPo } = await db.$transaction(async (tx) => {
    const products = await tx.product.findMany({
      where: { id: { in: deductions.map((d) => d.productId) } },
      select: { id: true, stockQty: true },
    });
    const stockMap = new Map(products.map((p) => [p.id, p.stockQty]));
    const shortages = computeStockShortages(deductions, stockMap);
    const isBackorder = shortages.length > 0;
    const initialStatus: OrderStatus = isBackorder ? "PENDING_APPROVAL" : "PENDING_PAYMENT";
    const expiresAt = isBackorder
      ? null
      : new Date(Date.now() + quoted.settings.unpaidExpireHours * 3600_000);

    if (quoted.couponApplied) {
      await tx.coupon.update({
        where: { code: quoted.couponApplied },
        data: { usedCount: { increment: 1 } },
      });
    }

    if (userId) {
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

    const createdOrder = await tx.order.create({
      data: {
        orderNo,
        userId: userId ?? null,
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
            note: isBackorder
              ? "สินค้าบางรายการสต็อกไม่พอ — ระบบสร้างใบสั่งซื้อ (Auto-PO) และรอแอดมินอนุมัติ"
              : "รอโอนชำระพร้อมเพย์และตรวจสอบสลิป",
            actorId: userId ?? null,
          },
        },
      },
      include: { items: true, events: true },
    });

    let createdAutoPo: { id: string; poNo: string } | null = null;
    if (isBackorder) {
      createdAutoPo = await createAutoPurchaseOrderInTx(tx, {
        orderId: createdOrder.id,
        orderNo: createdOrder.orderNo,
        customerName: input.customerName,
        customerPhone: phone,
        actorId: userId ?? "SYSTEM",
        shortages,
      });
    }

    return { order: createdOrder, autoPo: createdAutoPo };
  });

  await notifyOrderStatus(
    order.orderNo,
    order.status as OrderStatus,
    autoPo ? { poId: autoPo.id, poNo: autoPo.poNo } : undefined
  );
  return { ...order, autoPurchaseOrder: autoPo };
}
