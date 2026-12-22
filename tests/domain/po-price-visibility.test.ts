import { describe, expect, it } from "vitest";
import { buildOrderFlexMessage } from "@/services/adapters/line-flex";
import { buildJessyOrderSummaryFlex } from "@/services/adapters/line-jessy-flex";
import { buildJessyOrderCreatedReply } from "@/services/jessy-order-replies";

describe("Customer price hiding while waiting for factory PO confirmation", () => {
  it("hides price in LINE order flex when hidePrice is true", () => {
    const flex = buildOrderFlexMessage({
      orderNo: "SB261211-TEST",
      statusLabel: "รออนุมัติ / สั่งผลิต",
      totalBaht: 999,
      hidePrice: true,
      detailLine: "กำลังรอสรุปราคาจากโรงงาน",
      trackUrl: "https://example.com/track",
    });
    const raw = JSON.stringify(flex);
    expect(raw).not.toContain("999");
    expect(raw).toContain("รอสรุปราคาจากโรงงาน");
  });

  it("shows price in LINE order flex when hidePrice is false/omitted", () => {
    const flex = buildOrderFlexMessage({
      orderNo: "SB261211-TEST",
      statusLabel: "ชำระเงินแล้ว",
      totalBaht: 999,
      detailLine: "ยืนยันยอดแล้ว",
      trackUrl: "https://example.com/track",
    });
    const raw = JSON.stringify(flex);
    expect(raw).toContain("999");
  });

  it("shows latest prices and 3-day delivery SLA in Jessy order summary flex even when hasBackorder is true", () => {
    const flex = buildJessyOrderSummaryFlex({
      lines: [
        { productName: "พอร์คชอป", quantity: 3, unitPriceBaht: 120, lineTotalBaht: 360 },
      ],
      pricingTier: "RETAIL",
      subtotalBaht: 360,
      discountBaht: 0,
      shippingBaht: 150,
      totalBaht: 510,
      deliveryMethod: "COLD_CHAIN",
      customerName: "สมชาย",
      customerPhone: "0812345678",
      addressText: "123 กทม",
      postalCode: "10230",
      hasBackorder: true,
    });
    const raw = JSON.stringify(flex);
    expect(raw).toContain("360");
    expect(raw).toContain("510");
    expect(raw).toContain("ไม่เกิน 3 วัน");
    expect(raw).not.toContain("รอสรุปราคาจากโรงงาน");
  });

  it("omits price in Jessy order created reply when status is PENDING_APPROVAL", () => {
    const res = buildJessyOrderCreatedReply({
      orderNo: "SB261211-ABCD",
      totalBaht: 1250,
      status: "PENDING_APPROVAL",
    });
    expect(res.text).toContain("SB261211-ABCD");
    expect(res.text).not.toContain("1,250");
    expect(res.text).toContain("โรงงาน");
  });
});
