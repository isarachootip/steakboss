import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyPassword } from "@/lib/auth/password";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    salesAgent: {
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({ db: mockDb }));

import {
  findUserByLoginIdentifier,
  registerCustomerAccount,
} from "@/services/auth-customer.service";
import { updateFactoryStaffAccount } from "@/services/factory.service";
import { updateSalesAgentByAdmin } from "@/services/sales-agent.service";

describe("user-accounts services (Customer, Factory, Sales Agent)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.$transaction.mockImplementation(async (fn: (tx: typeof mockDb) => unknown) => fn(mockDb));
  });

  it("looks up users by normalized phone or email identifier", async () => {
    mockDb.user.findUnique.mockResolvedValue({ id: "u-1", role: "CUSTOMER" });
    await findUserByLoginIdentifier({ kind: "phone", value: "0893334444" });
    expect(mockDb.user.findUnique).toHaveBeenCalledWith({ where: { phone: "0893334444" } });

    await findUserByLoginIdentifier({ kind: "email", value: "customer@steakboss.local" });
    expect(mockDb.user.findUnique).toHaveBeenCalledWith({
      where: { email: "customer@steakboss.local" },
    });
  });

  it("registers a new CUSTOMER account with hashed password and rejects duplicate phone", async () => {
    mockDb.user.findUnique.mockResolvedValue(null);
    mockDb.user.create.mockImplementation(async ({ data }) => ({
      id: "cust-1",
      ...data,
    }));

    const created = await registerCustomerAccount({
      name: "คุณลูกค้า",
      phone: "0893334444",
      email: "customer@steakboss.local",
      password: "cust1234",
    });

    expect(created.role).toBe("CUSTOMER");
    const callArg = mockDb.user.create.mock.calls[0]?.[0] as { data: { passwordHash: string } };
    expect(verifyPassword("cust1234", callArg.data.passwordHash)).toBe(true);

    mockDb.user.findUnique.mockResolvedValueOnce({
      id: "cust-1",
      passwordHash: "hash",
      isActive: true,
    });
    await expect(
      registerCustomerAccount({
        name: "ซ้ำ",
        phone: "0893334444",
        password: "cust1234",
      })
    ).rejects.toThrow("เบอร์โทรศัพท์นี้มีบัญชีผู้ใช้งานแล้ว");
  });

  it("suspends and resets password for FACTORY staff accounts only", async () => {
    mockDb.user.findUnique.mockResolvedValueOnce({
      id: "fac-u1",
      role: "FACTORY",
      phone: null,
    });
    mockDb.user.update.mockResolvedValueOnce({
      id: "fac-u1",
      role: "FACTORY",
      isActive: false,
    });

    const updated = await updateFactoryStaffAccount("fac-u1", {
      isActive: false,
      password: "newfacpassword",
    });
    expect(updated.isActive).toBe(false);
    const updateArg = mockDb.user.update.mock.calls[0]?.[0] as {
      data: { passwordHash?: string; isActive?: boolean };
    };
    expect(updateArg.data.isActive).toBe(false);
    expect(verifyPassword("newfacpassword", updateArg.data.passwordHash!)).toBe(true);

    // Rejects non-FACTORY users
    mockDb.user.findUnique.mockResolvedValueOnce({
      id: "owner-1",
      role: "OWNER",
      phone: null,
    });
    await expect(
      updateFactoryStaffAccount("owner-1", { isActive: false })
    ).rejects.toThrow("ไม่พบบัญชีพนักงานโรงงานนี้");
  });

  it("updates Sales Agent login email and password hash via admin", async () => {
    mockDb.salesAgent.findUnique.mockResolvedValueOnce({
      id: "sa-1",
      userId: "sa-u1",
      status: "ACTIVE",
    });
    mockDb.user.findUnique.mockResolvedValueOnce(null);
    mockDb.user.update.mockResolvedValueOnce({ id: "sa-u1" });
    mockDb.salesAgent.update.mockResolvedValueOnce({ id: "sa-1", status: "ACTIVE" });

    await updateSalesAgentByAdmin(
      "sa-1",
      { email: "agent@steakboss.local", password: "agentnew123" },
      "owner-1"
    );

    const userUpdate = mockDb.user.update.mock.calls[0]?.[0] as {
      data: { email?: string; passwordHash?: string };
    };
    expect(userUpdate.data.email).toBe("agent@steakboss.local");
    expect(verifyPassword("agentnew123", userUpdate.data.passwordHash!)).toBe(true);
  });
});
