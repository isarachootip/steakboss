import { describe, expect, it } from "vitest";
import {
  canTransitionOrder,
  generateOrderNo,
  isPaymentMethodAllowedForChannel,
  normalizePhone,
} from "@/domain/order";
import { checkoutRequestSchema } from "@/schemas/order.schema";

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
    expect(canTransitionOrder("PACKING", "SHIPPED")).toBe(true);
    expect(canTransitionOrder("SHIPPED", "DELIVERED")).toBe(true);

    expect(canTransitionOrder("DELIVERED", "CANCELLED")).toBe(false);
    expect(canTransitionOrder("CANCELLED", "PAID")).toBe(false);
    expect(canTransitionOrder("PENDING_PAYMENT", "SHIPPED")).toBe(false);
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
