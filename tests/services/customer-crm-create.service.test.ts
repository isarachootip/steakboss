import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyPassword } from "@/lib/auth/password";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    salesAgent: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock("@/lib/db", () => ({ db: mockDb }));

import {
  createCrmCustomer,
  createCrmCustomerSchema,
} from "@/services/customer-crm-create.service";

describe("createCrmCustomer service & schema", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates Thai phone, optional email/password, and rejects invalid inputs", () => {
    const ok = createCrmCustomerSchema.safeParse({
      name: "คุณมานี",
      phone: "081-222-3333",
      email: "manee@example.com",
      password: "secret123",
      canBuyWholesale: true,
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.phone).toBe("0812223333");
      expect(ok.data.canBuyWholesale).toBe(true);
    }

    expect(
      createCrmCustomerSchema.safeParse({
        name: "ก",
        phone: "123",
        password: "12",
      }).success
    ).toBe(false);
  });

  it("creates CUSTOMER with hashed password, DC scope, SA referral, and default address", async () => {
    mockDb.user.findUnique.mockResolvedValue(null);
    mockDb.salesAgent.findUnique.mockResolvedValue({
      id: "sa-1",
      dcId: "dc-hq",
      status: "ACTIVE",
    });
    mockDb.user.create.mockImplementation(async ({ data }) => ({
      id: "cust-new",
      ...data,
      createdAt: new Date("2026-12-29T10:00:00.000Z"),
      referredByAgent: {
        id: "sa-1",
        agentCode: "SA-0001",
        user: { name: "ตัวแทนเอ" },
        dc: { code: "DC-HQ" },
      },
    }));

    const parsed = createCrmCustomerSchema.parse({
      name: "คุณมานี",
      phone: "081-222-3333",
      email: "manee@example.com",
      password: "secret123",
      canBuyWholesale: true,
      referredByAgentId: "sa-1",
      addressLine: "123 ถนนรามอินทรา",
      postalCode: "10220",
    });

    const row = await createCrmCustomer(parsed, "dc-hq");
    expect(row.userId).toBe("cust-new");
    expect(row.canBuyWholesale).toBe(true);
    expect(row.referredByAgent?.agentCode).toBe("SA-0001");
    expect(row.address).toBe("123 ถนนรามอินทรา 10220");

    const createCall = mockDb.user.create.mock.calls[0]?.[0] as {
      data: { passwordHash: string; dcId: string };
    };
    expect(createCall.data.dcId).toBe("dc-hq");
    expect(verifyPassword("secret123", createCall.data.passwordHash)).toBe(true);
  });

  it("rejects duplicate phone and cross-DC sales agent assignment", async () => {
    mockDb.user.findUnique.mockResolvedValueOnce({ id: "dup-u" });
    const parsed = createCrmCustomerSchema.parse({
      name: "คุณซ้ำ",
      phone: "0812223333",
    });
    await expect(createCrmCustomer(parsed, "dc-hq")).rejects.toThrow("มีบัญชีผู้ใช้งานในระบบแล้ว");

    mockDb.user.findUnique.mockResolvedValue(null);
    mockDb.salesAgent.findUnique.mockResolvedValueOnce({
      id: "sa-other",
      dcId: "dc-chiangmai",
      status: "ACTIVE",
    });
    const parsedCross = createCrmCustomerSchema.parse({
      name: "คุณข้ามเขต",
      phone: "0819998888",
      referredByAgentId: "sa-other",
    });
    await expect(createCrmCustomer(parsedCross, "dc-hq")).rejects.toThrow(
      "ไม่สามารถผูกตัวแทน SA ของศูนย์กระจายสินค้าอื่นได้"
    );
  });
});
