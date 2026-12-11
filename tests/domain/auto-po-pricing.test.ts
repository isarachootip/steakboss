import { describe, expect, it } from "vitest";
import { resolvePoCustomerDisplay } from "@/components/admin/po-ui-helpers";
import { calculateAutoPoOrderPricing } from "@/domain/auto-po-pricing";

describe("resolvePoCustomerDisplay", () => {
  it("resolves Auto-PO customer from sourceOrder", () => {
    const res = resolvePoCustomerDisplay({
      poMode: "STANDARD",
      customerName: "",
      customerPhone: "",
      sourceOrder: {
        orderNo: "SB261210-93YS",
        customerName: "ทรงชัย",
        customerPhone: "0812345678",
      },
    });
    expect(res).toEqual({
      name: "คุณทรงชัย",
      badge: "Auto-PO",
      meta: "SB261210-93YS",
    });
  });

  it("does not duplicate คุณ prefix if customerName already starts with คุณ", () => {
    const res = resolvePoCustomerDisplay({
      poMode: "QUICK_QUOTE",
      customerName: "คุณสมหญิง",
      customerPhone: "0891112222",
      sourceOrder: null,
    });
    expect(res).toEqual({
      name: "คุณสมหญิง",
      badge: "Quick PO",
      meta: "0891112222",
    });
  });

  it("resolves Quick PO customer without sourceOrder", () => {
    const res = resolvePoCustomerDisplay({
      poMode: "QUICK_QUOTE",
      customerName: "ร้านสเต๊กลุงหนวด",
      customerPhone: "",
      sourceOrder: null,
    });
    expect(res).toEqual({
      name: "ร้านสเต๊กลุงหนวด",
      badge: "Quick PO",
      meta: null,
    });
  });

  it("returns null name for stock replenishment PO without customer", () => {
    const res = resolvePoCustomerDisplay({
      poMode: "STANDARD",
      customerName: "",
      customerPhone: "",
      sourceOrder: null,
    });
    expect(res).toEqual({
      name: null,
      badge: null,
      meta: null,
    });
  });
});

describe("calculateAutoPoOrderPricing", () => {
  it("recalculates item line totals, subtotal, and grand total safely", () => {
    const result = calculateAutoPoOrderPricing({
      items: [
        { orderItemId: "i1", quantity: 3, unitPriceBaht: 125.5 },
        { orderItemId: "i2", quantity: 2, unitPriceBaht: 89 },
      ],
      shippingBaht: 150,
      discountBaht: 20,
      codFeeBaht: 0,
    });
    expect(result.items).toEqual([
      { orderItemId: "i1", quantity: 3, unitPriceBaht: 125.5, lineTotalBaht: 376.5 },
      { orderItemId: "i2", quantity: 2, unitPriceBaht: 89, lineTotalBaht: 178 },
    ]);
    expect(result.subtotalBaht).toBe(554.5);
    expect(result.totalBaht).toBe(684.5);
  });

  it("clamps totalBaht to 0 if discount exceeds subtotal + fees", () => {
    const result = calculateAutoPoOrderPricing({
      items: [{ orderItemId: "i1", quantity: 1, unitPriceBaht: 50 }],
      shippingBaht: 0,
      discountBaht: 100,
      codFeeBaht: 0,
    });
    expect(result.totalBaht).toBe(0);
  });
});
