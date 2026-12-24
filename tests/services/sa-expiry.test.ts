import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { processSalesAgentCycles } from "@/services/sa-expiry.service";

describe("sa-expiry.service (2,000 THB anniversary renewal vs expiry preserving ELIGIBLE payouts)", () => {
  it("renews SA >= 2,000 THB and expires SA < 2,000 THB while unbinding customers and voiding only PENDING entries", async () => {
    const now = new Date("2027-01-05T00:00:00Z");
    const agentUpdates: Array<Record<string, unknown>> = [];
    const userUnbinds: Array<Record<string, unknown>> = [];
    const commissionVoids: Array<Record<string, unknown>> = [];

    const mockTx = {
      salesAgent: {
        update: vi.fn().mockImplementation(async (args: Record<string, unknown>) => {
          agentUpdates.push(args);
          return args;
        }),
      },
      user: {
        updateMany: vi.fn().mockImplementation(async (args: Record<string, unknown>) => {
          userUnbinds.push(args);
          return { count: 3 };
        }),
      },
      commissionEntry: {
        updateMany: vi.fn().mockImplementation(async (args: Record<string, unknown>) => {
          commissionVoids.push(args);
          return { count: 1 };
        }),
      },
    };

    const mockClient = {
      salesAgent: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "sa-renew",
            userId: "u-renew",
            agentCode: "SA-0001",
            status: "ACTIVE",
            annualQuotaBaht: 2000,
            cycleStartsAt: new Date("2026-01-01T00:00:00Z"),
            cycleEndsAt: new Date("2027-01-01T00:00:00Z"),
            lastReminderAt: null,
            user: { id: "u-renew", name: "SA Pass", lineUserId: null },
          },
          {
            id: "sa-expire",
            userId: "u-expire",
            agentCode: "SA-0002",
            status: "ACTIVE",
            annualQuotaBaht: 2000,
            cycleStartsAt: new Date("2026-01-01T00:00:00Z"),
            cycleEndsAt: new Date("2027-01-01T00:00:00Z"),
            lastReminderAt: null,
            user: { id: "u-expire", name: "SA Fail", lineUserId: null },
          },
        ]),
        update: vi.fn().mockImplementation(async (args: Record<string, unknown>) => {
          agentUpdates.push(args);
          return args;
        }),
      },
      order: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ subtotalBaht: 2500, discountBaht: 100 }])
          .mockResolvedValueOnce([{ subtotalBaht: 1500, discountBaht: 0 }]),
      },
      $transaction: vi.fn().mockImplementation(async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
    } as unknown as PrismaClient;

    const summary = await processSalesAgentCycles(now, mockClient);
    expect(summary).toEqual({
      checkedCount: 2,
      renewedCount: 1,
      expiredCount: 1,
      remindedCount: 0,
    });

    // Expired agent customers must be returned to DC (referredByAgentId: null)
    expect(userUnbinds[0]).toEqual({
      where: { referredByAgentId: "sa-expire" },
      data: { referredByAgentId: null },
    });

    // Only PENDING commissions are voided; ELIGIBLE (already DELIVERED before expiry) remain payable!
    expect(commissionVoids[0]?.where).toEqual({
      agentId: "sa-expire",
      status: "PENDING",
    });
  });
});
