import { describe, expect, it } from "vitest";
import {
  isOrderRevenuePending,
  isOrderRevenueRealized,
  isQuickPoRevenuePending,
  isQuickPoRevenueRealized,
  summarizeCashflowReport,
} from "@/domain/cashflow";
import { summarizeExpenseReport } from "@/domain/expense";

describe("cashflow domain", () => {
  it("classifies realized vs pending orders accurately", () => {
    expect(
      isOrderRevenueRealized({
        status: "PAID",
        paymentMethod: "PROMPTPAY",
        codSettled: false,
        totalBaht: 500,
      })
    ).toBe(true);

    expect(
      isOrderRevenuePending({
        status: "PENDING_PAYMENT",
        paymentMethod: "PROMPTPAY",
        codSettled: false,
        totalBaht: 500,
      })
    ).toBe(true);

    expect(
      isOrderRevenueRealized({
        status: "SHIPPED",
        paymentMethod: "COD",
        codSettled: false,
        totalBaht: 800,
      })
    ).toBe(false);
    expect(
      isOrderRevenuePending({
        status: "SHIPPED",
        paymentMethod: "COD",
        codSettled: false,
        totalBaht: 800,
      })
    ).toBe(true);

    expect(
      isOrderRevenueRealized({
        status: "DELIVERED",
        paymentMethod: "COD",
        codSettled: true,
        totalBaht: 800,
      })
    ).toBe(true);

    expect(
      isOrderRevenueRealized({
        status: "CANCELLED",
        paymentMethod: "PROMPTPAY",
        codSettled: false,
        totalBaht: 500,
      })
    ).toBe(false);
    expect(
      isOrderRevenuePending({
        status: "CANCELLED",
        paymentMethod: "PROMPTPAY",
        codSettled: false,
        totalBaht: 500,
      })
    ).toBe(false);
  });

  it("classifies realized vs pending Quick PO revenue", () => {
    expect(
      isQuickPoRevenueRealized({
        status: "OPEN",
        customerPaymentStatus: "VERIFIED",
        customerTotalBaht: 2500,
      })
    ).toBe(true);
    expect(
      isQuickPoRevenuePending({
        status: "WAITING_CUSTOMER_PAYMENT",
        customerPaymentStatus: "SLIP_SUBMITTED",
        customerTotalBaht: 2500,
      })
    ).toBe(true);
    expect(
      isQuickPoRevenueRealized({
        status: "CANCELLED",
        customerPaymentStatus: "VERIFIED",
        customerTotalBaht: 2500,
      })
    ).toBe(false);
  });

  it("summarizes income, expense, pending receivables, and net cashflow", () => {
    const { summary: expenseSummary } = summarizeExpenseReport({
      poShippings: [{ supplierShippingBaht: 120, customerShippingBaht: 60 }],
      operatingExpenses: [
        { category: "PACKAGING", amountBaht: 300 },
        { category: "MARKETING", amountBaht: 200 },
      ],
    });

    const { summary, incomeByCategory } = summarizeCashflowReport({
      realizedOrderTotals: [1000, 500],
      realizedQuickPoTotals: [2000],
      pendingReceivableTotals: [450],
      manualIncomes: [
        { category: "OFFLINE_SALE", amountBaht: 350 },
        { category: "SHIPPING_EXTRA", amountBaht: 50 },
      ],
      expenseSummary,
    });

    expect(summary.orderIncomeBaht).toBe(1500);
    expect(summary.quickPoIncomeBaht).toBe(2000);
    expect(summary.manualIncomeBaht).toBe(400);
    expect(summary.totalIncomeBaht).toBe(3900);
    expect(summary.pendingReceivableBaht).toBe(450);
    expect(summary.totalExpenseBaht).toBe(620);
    expect(summary.combinedShippingAndBoxBaht).toBe(420);
    expect(summary.netCashflowBaht).toBe(3280);
    expect(incomeByCategory[0]?.category).toBe("QUICK_PO_REVENUE");
  });
});
