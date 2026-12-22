import { describe, expect, it } from "vitest";
import { summarizeExpenseReport } from "@/domain/expense";

describe("expense domain", () => {
  it("aggregates PO shipping/box fees and standalone operating expenses accurately", () => {
    const { summary, byCategory } = summarizeExpenseReport({
      poShippings: [
        { supplierShippingBaht: 80, customerShippingBaht: 80 },
        { supplierShippingBaht: 120, customerShippingBaht: 0 },
      ],
      operatingExpenses: [
        { category: "PACKAGING", amountBaht: 450 },
        { category: "SHIPPING", amountBaht: 250 },
        { category: "MARKETING", amountBaht: 1200 },
        { category: "PACKAGING", amountBaht: 150 },
      ],
    });

    expect(summary.poShippingCount).toBe(2);
    expect(summary.poShippingTotalBaht).toBe(200);
    expect(summary.poCustomerShippingRecoveredBaht).toBe(80);
    expect(summary.poNetShippingCostBaht).toBe(120);
    expect(summary.operatingExpenseCount).toBe(4);
    expect(summary.operatingExpenseTotalBaht).toBe(2050);
    expect(summary.operatingShippingAndPackagingBaht).toBe(850);
    expect(summary.combinedShippingAndBoxBaht).toBe(1050);
    expect(summary.grandTotalExpenseBaht).toBe(2250);

    expect(byCategory[0]?.category).toBe("MARKETING");
    expect(byCategory[0]?.totalBaht).toBe(1200);
    expect(byCategory.find((c) => c.category === "PACKAGING")?.totalBaht).toBe(600);
    expect(byCategory.find((c) => c.category === "PO_SHIPPING")?.totalBaht).toBe(200);
  });

  it("handles empty inputs cleanly", () => {
    const { summary, byCategory } = summarizeExpenseReport({
      poShippings: [],
      operatingExpenses: [],
    });

    expect(summary.grandTotalExpenseBaht).toBe(0);
    expect(summary.combinedShippingAndBoxBaht).toBe(0);
    expect(byCategory).toHaveLength(0);
  });
});
