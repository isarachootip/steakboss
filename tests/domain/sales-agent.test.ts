import { describe, expect, it } from "vitest";
import {
  assertCanEnrollUserAsSalesAgent,
  calculateOrderCommission,
  canBindCustomerToAgent,
  computeNextCycleWindow,
  evaluateAnnualQuota,
  formatPayoutNo,
  generateAgentCode,
  normalizeAgentCode,
} from "@/domain/sales-agent";

describe("Sales Agent pure domain rules (6%/3% commission, 2,000 THB/yr quota, attribution)", () => {
  it("formats agent codes and payout numbers deterministically", () => {
    expect(generateAgentCode(1)).toBe("SA-0001");
    expect(generateAgentCode(42)).toBe("SA-0042");
    expect(normalizeAgentCode(" sa-0007 ")).toBe("SA-0007");
    expect(formatPayoutNo("202612", 3)).toBe("PAY-202612-0003");
  });

  it("computes 6% when SA places order and 3% when customer self-orders, excluding shipping", () => {
    // 10 pcs at 112.50 = 1125 net (after 50 coupon = 1075), shipping is excluded
    const saPlaced = calculateOrderCommission({
      subtotalBaht: 1125,
      discountBaht: 50,
      sourceType: "SA_PLACED",
    });
    expect(saPlaced.baseAmountBaht).toBe(1075);
    expect(saPlaced.ratePct).toBe(6);
    expect(saPlaced.commissionBaht).toBe(64.5);

    const selfOrdered = calculateOrderCommission({
      subtotalBaht: 1000,
      discountBaht: 0,
      sourceType: "CUSTOMER_SELF",
    });
    expect(selfOrdered.baseAmountBaht).toBe(1000);
    expect(selfOrdered.ratePct).toBe(3);
    expect(selfOrdered.commissionBaht).toBe(30);
  });

  it("evaluates 2,000 THB anniversary quota: reminder stages, renewal, and expiry", () => {
    const start = new Date("2026-01-01T00:00:00Z");
    const { cycleEndsAt } = computeNextCycleWindow(start);

    // 20 days before expiry with 1,200 THB -> 30D reminder
    const warn30 = evaluateAnnualQuota({
      deliveredVolumeBaht: 1200,
      quotaBaht: 2000,
      cycleEndsAt,
      now: new Date(cycleEndsAt.getTime() - 20 * 86_400_000),
    });
    expect(warn30.progressPct).toBe(60);
    expect(warn30.remainingBaht).toBe(800);
    expect(warn30.reminderStage).toBe("30D");
    expect(warn30.shouldExpire).toBe(false);

    // 5 days before expiry -> 7D reminder
    const warn7 = evaluateAnnualQuota({
      deliveredVolumeBaht: 1999,
      quotaBaht: 2000,
      cycleEndsAt,
      now: new Date(cycleEndsAt.getTime() - 5 * 86_400_000),
    });
    expect(warn7.reminderStage).toBe("7D");

    // After cycle ends with < 2,000 -> shouldExpire = true
    const expired = evaluateAnnualQuota({
      deliveredVolumeBaht: 1999.5,
      quotaBaht: 2000,
      cycleEndsAt,
      now: new Date(cycleEndsAt.getTime() + 1000),
    });
    expect(expired.shouldExpire).toBe(true);
    expect(expired.shouldRenew).toBe(false);

    // After cycle ends with >= 2,000 -> shouldRenew = true
    const renewed = evaluateAnnualQuota({
      deliveredVolumeBaht: 2000,
      quotaBaht: 2000,
      cycleEndsAt,
      now: new Date(cycleEndsAt.getTime() + 1000),
    });
    expect(renewed.isMet).toBe(true);
    expect(renewed.shouldRenew).toBe(true);
    expect(renewed.shouldExpire).toBe(false);
  });

  it("enforces first-touch permanent customer attribution and blocks self-referral or inactive agents", () => {
    expect(
      canBindCustomerToAgent({
        existingAgentId: null,
        candidateAgentId: "sa-1",
        candidateAgentStatus: "ACTIVE",
        customerUserId: "u-cust",
        agentUserId: "u-sa",
      }).allowed
    ).toBe(true);

    expect(
      canBindCustomerToAgent({
        existingAgentId: "sa-old",
        candidateAgentId: "sa-new",
        candidateAgentStatus: "ACTIVE",
      }).allowed
    ).toBe(false);

    expect(
      canBindCustomerToAgent({
        existingAgentId: null,
        candidateAgentId: "sa-1",
        candidateAgentStatus: "EXPIRED",
      }).allowed
    ).toBe(false);

    expect(
      canBindCustomerToAgent({
        existingAgentId: null,
        candidateAgentId: "sa-1",
        candidateAgentStatus: "ACTIVE",
        customerUserId: "u-same",
        agentUserId: "u-same",
      }).allowed
    ).toBe(false);
  });

  it("blocks enrolling staff/factory accounts as sales agents while allowing customers", () => {
    for (const protectedRole of ["OWNER", "ADMIN", "PACKER", "FACTORY"]) {
      expect(() => assertCanEnrollUserAsSalesAgent(protectedRole)).toThrow(
        /พนักงาน|โรงงาน/
      );
    }

    for (const allowedRole of ["CUSTOMER", "WHOLESALE", "SALES_AGENT"]) {
      expect(() => assertCanEnrollUserAsSalesAgent(allowedRole)).not.toThrow();
    }
  });
});
