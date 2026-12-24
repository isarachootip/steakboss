import { describe, expect, it, vi } from "vitest";
import type { Prisma, PrismaClient } from "@prisma/client";
import {
  createOrderCommissionInTx,
  createPayoutBatches,
  markOrderCommissionEligibleInTx,
  markPayoutPaid,
  voidOrderCommissionInTx,
} from "@/services/commission.service";

describe("commission.service lifecycle (6%/3% -> DELIVERED -> Payout Batch -> Expense)", () => {
  it("creates 6% SA_PLACED and 3% CUSTOMER_SELF entries on net subtotal excluding shipping", async () => {
    const created: Array<Record<string, unknown>> = [];
    const mockTx = {
      commissionEntry: {
        create: vi.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => {
          created.push(args.data);
          return { id: "ce-1", ...args.data };
        }),
      },
    } as unknown as Prisma.TransactionClient;

    await createOrderCommissionInTx(mockTx, {
      orderId: "ord-1",
      dcId: "dc-1",
      attributedAgentId: "sa-1",
      orderedByAgentId: "sa-1",
      subtotalBaht: 1125,
      discountBaht: 25,
    });
    expect(created[0]).toMatchObject({
      sourceType: "SA_PLACED",
      ratePct: 6,
      baseAmountBaht: 1100,
      commissionBaht: 66,
      status: "PENDING",
    });

    await createOrderCommissionInTx(mockTx, {
      orderId: "ord-2",
      dcId: "dc-1",
      attributedAgentId: "sa-1",
      orderedByAgentId: null,
      subtotalBaht: 1000,
      discountBaht: 0,
    });
    expect(created[1]).toMatchObject({
      sourceType: "CUSTOMER_SELF",
      ratePct: 3,
      baseAmountBaht: 1000,
      commissionBaht: 30,
      status: "PENDING",
    });
  });

  it("transitions PENDING -> ELIGIBLE on DELIVERED and voids unpaid entries on CANCELLED", async () => {
    const updates: Array<Record<string, unknown>> = [];
    const mockTx = {
      commissionEntry: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ id: "ce-1", status: "PENDING" })
          .mockResolvedValueOnce({ id: "ce-2", status: "ELIGIBLE" })
          .mockResolvedValueOnce({ id: "ce-3", status: "PAID" }),
        update: vi.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => {
          updates.push(args.data);
          return args;
        }),
      },
    } as unknown as Prisma.TransactionClient;

    expect(await markOrderCommissionEligibleInTx(mockTx, "ord-1")).toBe(true);
    expect(updates[0]?.status).toBe("ELIGIBLE");

    expect(await voidOrderCommissionInTx(mockTx, "ord-2", "ลูกค้ายกเลิก")).toBe(true);
    expect(updates[1]).toMatchObject({ status: "VOIDED", voidReason: "ลูกค้ายกเลิก" });

    // Already PAID entry must not be overwritten to VOIDED
    expect(await voidOrderCommissionInTx(mockTx, "ord-3", "ยกเลิก")).toBe(false);
  });

  it("creates DC-scoped payout batches and posts OperatingExpense (COMMISSION) when marked PAID", async () => {
    const expenseCreates: Array<Record<string, unknown>> = [];
    const entryUpdates: Array<Record<string, unknown>> = [];

    const mockTx = {
      commissionEntry: {
        findMany: vi.fn().mockResolvedValue([
          { id: "e1", agentId: "sa-1", commissionBaht: 60 },
          { id: "e2", agentId: "sa-1", commissionBaht: 37.5 },
        ]),
        updateMany: vi.fn().mockImplementation(async (args: Record<string, unknown>) => {
          entryUpdates.push(args);
          return { count: 2 };
        }),
      },
      commissionPayout: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => ({
          id: "pay-1",
          ...args.data,
        })),
        findUnique: vi.fn().mockResolvedValue({
          id: "pay-1",
          payoutNo: "PAY-202612-0001",
          dcId: "dc-1",
          agentId: "sa-1",
          periodLabel: "รอบ ธ.ค. 69",
          totalAmountBaht: 97.5,
          status: "DRAFT",
          note: "",
          agent: { agentCode: "SA-0001", user: { name: "สมชาย ตัวแทน", lineUserId: null } },
          dc: { name: "SteakBoss DC หลัก" },
        }),
        update: vi.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => ({
          id: "pay-1",
          payoutNo: "PAY-202612-0001",
          periodLabel: "รอบ ธ.ค. 69",
          totalAmountBaht: 97.5,
          ...args.data,
        })),
      },
      operatingExpense: {
        create: vi.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => {
          expenseCreates.push(args.data);
          return { id: "exp-1", ...args.data };
        }),
      },
    };

    const mockClient = {
      $transaction: vi.fn().mockImplementation(async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
    } as unknown as PrismaClient;

    const batches = await createPayoutBatches(
      { dcId: "dc-1", periodLabel: "รอบ ธ.ค. 69", note: "" },
      mockClient
    );
    expect(batches).toHaveLength(1);
    expect(batches[0]?.totalAmountBaht).toBe(97.5);
    expect(batches[0]?.entryCount).toBe(2);

    const paid = await markPayoutPaid(
      "pay-1",
      { slipUrl: "https://example.com/slip.jpg", transferRef: "REF-123" },
      { userId: "owner-1", name: "เจ้าของร้าน" },
      mockClient
    );
    expect(paid.expenseId).toBe("exp-1");
    expect(expenseCreates[0]).toMatchObject({
      dcId: "dc-1",
      category: "COMMISSION",
      amountBaht: 97.5,
      receiptNo: "PAY-202612-0001",
    });
    expect(entryUpdates.some((u) => (u.data as Record<string, unknown>)?.status === "PAID")).toBe(true);
  });
});
