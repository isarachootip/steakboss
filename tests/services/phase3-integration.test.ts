import { describe, expect, it, vi } from "vitest";
import type { Prisma, PrismaClient } from "@prisma/client";
import { updateCrmCustomer } from "@/services/customer-crm-update.service";
import { createAutoPurchaseOrderInTx } from "@/services/purchase-order-auto.service";
import { buildSaReferralUrl } from "@/services/sales-agent-portal.service";
import { listPaymentAccounts } from "@/services/payment-account-store";

describe("Phase 3: Customer CRM Wholesale & SA Assignment", () => {
  it("toggles canBuyWholesale and binds an active SA in the same DC", async () => {
    const mockClient = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: "u1", role: "CUSTOMER" }),
        update: vi.fn().mockResolvedValue({
          id: "u1",
          role: "CUSTOMER",
          canBuyWholesale: true,
          referredByAgentId: "sa1",
          referredByAgent: {
            id: "sa1",
            agentCode: "SA-0001",
            user: { name: "สมชาย" },
            dc: { code: "DC-HQ" },
          },
        }),
      },
      salesAgent: {
        findUnique: vi.fn().mockResolvedValue({ id: "sa1", dcId: "dc1", status: "ACTIVE" }),
      },
    } as unknown as PrismaClient;

    const result = await updateCrmCustomer(
      "u1",
      { canBuyWholesale: true, referredByAgentId: "sa1" },
      "dc1",
      mockClient
    );

    expect(result.canBuyWholesale).toBe(true);
    expect(result.referredByAgent?.agentCode).toBe("SA-0001");
  });

  it("blocks cross-DC SA assignment when dcScope does not match", async () => {
    const mockClient = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: "u1", role: "CUSTOMER" }),
      },
      salesAgent: {
        findUnique: vi.fn().mockResolvedValue({ id: "sa2", dcId: "dc-other", status: "ACTIVE" }),
      },
    } as unknown as PrismaClient;

    await expect(
      updateCrmCustomer("u1", { referredByAgentId: "sa2" }, "dc1", mockClient)
    ).rejects.toThrow("ศูนย์กระจายสินค้าอื่น");
  });
});

describe("Phase 3: Auto-PO Factory & DC Binding", () => {
  it("binds source order DC and default factory when creating an Auto-PO", async () => {
    const createMock = vi.fn().mockResolvedValue({ id: "po1", poNo: "PO-202612-0001" });
    const mockTx = {
      product: {
        findMany: vi.fn().mockResolvedValue([
          { id: "p1", sku: "SB-01", name: "สเต็กหมู", costBaht: 70 },
        ]),
      },
      purchaseOrder: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: createMock,
      },
      order: {
        findUnique: vi.fn().mockResolvedValue({ dcId: "dc-north" }),
      },
      factory: {
        findFirst: vi.fn().mockResolvedValue({ id: "fac-angthong", name: "โรงงานอ่างทอง" }),
      },
    } as unknown as Prisma.TransactionClient;

    const created = await createAutoPurchaseOrderInTx(mockTx, {
      orderId: "ord-1",
      orderNo: "SB-1001",
      customerName: "ลูกค้าทดสอบ",
      customerPhone: "0812345678",
      shortages: [
        {
          productId: "p1",
          neededQty: 10,
          availableQty: 2,
          shortageQty: 8,
        },
      ],
    });

    expect(created.poNo).toBe("PO-202612-0001");
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          dcId: "dc-north",
          factoryId: "fac-angthong",
          factoryStatus: "PENDING",
          supplierName: "โรงงานอ่างทอง",
        }),
      })
    );
  });
});

describe("Phase 3: SA Referral URL & Multi-DC Payment Accounts", () => {
  it("builds LIFF URL when NEXT_PUBLIC_LINE_LIFF_ID is set and fallback otherwise", () => {
    const prevLiff = process.env.NEXT_PUBLIC_LINE_LIFF_ID;
    const prevApp = process.env.NEXT_PUBLIC_APP_URL;

    process.env.NEXT_PUBLIC_LINE_LIFF_ID = "123456-abcdef";
    expect(buildSaReferralUrl("SA-0009")).toBe(
      "https://liff.line.me/123456-abcdef?next=%2F%3Fref%3DSA-0009"
    );

    delete process.env.NEXT_PUBLIC_LINE_LIFF_ID;
    process.env.NEXT_PUBLIC_APP_URL = "https://steakboss.shop/";
    expect(buildSaReferralUrl("SA-0009")).toBe("https://steakboss.shop/liff?ref=SA-0009");

    if (prevLiff === undefined) delete process.env.NEXT_PUBLIC_LINE_LIFF_ID;
    else process.env.NEXT_PUBLIC_LINE_LIFF_ID = prevLiff;
    if (prevApp === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevApp;
  });

  it("does not leak global payment accounts when fallbackGlobal is false", async () => {
    const findManyMock = vi.fn().mockResolvedValue([]);
    const mockClient = {
      paymentAccount: {
        count: vi.fn().mockResolvedValue(2),
        findMany: findManyMock,
      },
    } as unknown as PrismaClient;

    const list = await listPaymentAccounts(mockClient, "dc-empty", {
      fallbackGlobal: false,
    });
    expect(list).toEqual([]);
    expect(findManyMock).toHaveBeenCalledTimes(1);
    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { dcId: "dc-empty" } })
    );
  });
});
