import { describe, expect, it } from "vitest";
import {
  buildOrderPaymentShareMessage,
  canAdminCancelOrder,
  canCustomerCancelOrder,
  canTransitionOrder,
  generateOrderNo,
  isPaymentMethodAllowedForChannel,
  normalizePhone,
  verifyCustomerOrderAccess,
} from "@/domain/order";
import {
  adminCreateOrderSchema,
  checkoutRequestSchema,
  customerCancelOrderSchema,
} from "@/schemas/order.schema";

describe("order domain", () => {
  it("enforces valid order state machine transitions", () => {
    expect(canTransitionOrder("PENDING_APPROVAL", "PENDING_PAYMENT")).toBe(true);
    expect(canTransitionOrder("PENDING_APPROVAL", "CANCELLED")).toBe(true);
    expect(canTransitionOrder("PENDING_APPROVAL", "PAID")).toBe(false);
    expect(canTransitionOrder("PENDING_APPROVAL", "PACKING")).toBe(false);
    expect(canTransitionOrder("PENDING_PAYMENT", "SLIP_SUBMITTED")).toBe(true);
    expect(canTransitionOrder("PENDING_PAYMENT", "PAID")).toBe(false);
    expect(canTransitionOrder("SLIP_SUBMITTED", "PAID")).toBe(true);
    expect(canTransitionOrder("PAID", "PACKING")).toBe(true);
    expect(canTransitionOrder("PAID", "DELIVERED")).toBe(true);
    expect(canTransitionOrder("CONFIRMED", "DELIVERED")).toBe(true);
    expect(canTransitionOrder("PACKING", "SHIPPED")).toBe(true);
    expect(canTransitionOrder("SHIPPED", "DELIVERED")).toBe(true);

    expect(canTransitionOrder("PENDING_PAYMENT", "DELIVERED")).toBe(false);
    expect(canTransitionOrder("SLIP_SUBMITTED", "DELIVERED")).toBe(false);
    expect(canTransitionOrder("DELIVERED", "CANCELLED")).toBe(false);
    expect(canTransitionOrder("CANCELLED", "PAID")).toBe(false);
    expect(canTransitionOrder("PENDING_PAYMENT", "SHIPPED")).toBe(false);
  });

  it("allows customer self-cancel only before payment submission", () => {
    expect(canCustomerCancelOrder("PENDING_APPROVAL")).toBe(true);
    expect(canCustomerCancelOrder("PENDING_PAYMENT")).toBe(true);

    expect(canCustomerCancelOrder("SLIP_SUBMITTED")).toBe(false);
    expect(canCustomerCancelOrder("CONFIRMED")).toBe(false);
    expect(canCustomerCancelOrder("PAID")).toBe(false);
    expect(canCustomerCancelOrder("PACKING")).toBe(false);
    expect(canCustomerCancelOrder("SHIPPED")).toBe(false);
    expect(canCustomerCancelOrder("DELIVERED")).toBe(false);
    expect(canCustomerCancelOrder("CANCELLED")).toBe(false);
    expect(canCustomerCancelOrder("UNKNOWN")).toBe(false);
  });

  it("allows admin cancel only for OWNER/ADMIN and cancellable statuses", () => {
    expect(canAdminCancelOrder("PENDING_PAYMENT", "OWNER")).toBe(true);
    expect(canAdminCancelOrder("SLIP_SUBMITTED", "ADMIN")).toBe(true);
    expect(canAdminCancelOrder("PAID", "OWNER")).toBe(true);
    expect(canAdminCancelOrder("PACKING", "ADMIN")).toBe(true);

    expect(canAdminCancelOrder("PENDING_PAYMENT", "PACKER")).toBe(false);
    expect(canAdminCancelOrder("PAID", "CUSTOMER")).toBe(false);
    expect(canAdminCancelOrder("SHIPPED", "OWNER")).toBe(false);
    expect(canAdminCancelOrder("DELIVERED", "OWNER")).toBe(false);
    expect(canAdminCancelOrder("CANCELLED", "OWNER")).toBe(false);
  });

  it("verifies customer order access by userId, normalized member phone, or guest phoneLast4", () => {
    expect(
      verifyCustomerOrderAccess({
        orderUserId: "u-1",
        orderPhone: "0812345678",
        sessionUserId: "u-1",
      })
    ).toBe(true);

    expect(
      verifyCustomerOrderAccess({
        orderUserId: null,
        orderPhone: "0812345678",
        sessionUserId: "u-2",
        sessionUserPhone: "+66 81-234-5678",
      })
    ).toBe(true);

    expect(
      verifyCustomerOrderAccess({
        orderUserId: null,
        orderPhone: "081-234-5678",
        phoneLast4: "5678",
      })
    ).toBe(true);

    expect(
      verifyCustomerOrderAccess({
        orderUserId: "u-1",
        orderPhone: "0812345678",
        sessionUserId: "u-other",
        phoneLast4: "9999",
      })
    ).toBe(false);

    expect(
      verifyCustomerOrderAccess({
        orderUserId: null,
        orderPhone: "0812345678",
      })
    ).toBe(false);
  });

  it("formats customer payment share message with orderNo, total, and URL", () => {
    const msg = buildOrderPaymentShareMessage(
      "SB261225-ABCD",
      1250,
      "https://steakboss.shop/orders/SB261225-ABCD/pay"
    );
    expect(msg).toContain("SB261225-ABCD");
    expect(msg).toContain("1,250.00");
    expect(msg).toContain("https://steakboss.shop/orders/SB261225-ABCD/pay");
  });

  it("validates customerCancelOrderSchema and adminCreateOrderSchema", () => {
    expect(
      customerCancelOrderSchema.safeParse({ reason: "สั่งผิด", phoneLast4: "5678" }).success
    ).toBe(true);
    expect(
      customerCancelOrderSchema.safeParse({ phoneLast4: "12" }).success
    ).toBe(false);

    expect(
      adminCreateOrderSchema.safeParse({
        items: [{ productId: "p1", quantity: 2 }],
        customerName: "สมชาย",
        customerPhone: "0812345678",
        deliveryMethod: "FACTORY_PICKUP",
        paymentMethod: "PROMPTPAY",
        channel: "LINE",
        isWholesalePricing: true,
      }).success
    ).toBe(true);
  });

  it("enforces PromptPay QR only across both LINE and Web (no COD)", () => {
    expect(isPaymentMethodAllowedForChannel("LINE", "PROMPTPAY")).toBe(true);
    expect(isPaymentMethodAllowedForChannel("LINE", "COD")).toBe(false);
    expect(isPaymentMethodAllowedForChannel("WEB", "PROMPTPAY")).toBe(true);
    expect(isPaymentMethodAllowedForChannel("WEB", "COD")).toBe(false);

    const parsedCod = checkoutRequestSchema.safeParse({
      items: [{ productId: "prod-1", quantity: 1 }],
      customerName: "ทดสอบ ปลายทาง",
      customerPhone: "0812345678",
      deliveryMethod: "FACTORY_PICKUP",
      paymentMethod: "COD",
      channel: "WEB",
    });
    expect(parsedCod.success).toBe(false);
  });

  it("generates order number with SBYYMMDD-XXXX format", () => {
    const no = generateOrderNo(new Date("2026-11-21T10:00:00Z"));
    expect(no).toMatch(/^SB261121-[A-Z0-9]{4}$/);
  });

  it("normalizes Thai phone formats", () => {
    expect(normalizePhone("081-234-5678")).toBe("0812345678");
    expect(normalizePhone("+66 81 234 5678")).toBe("0812345678");
  });
});
