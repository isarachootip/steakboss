import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { CreateSalesAgentInput } from "@/schemas/sales-agent.schema";
import { createOrEnrollSalesAgent } from "@/services/sales-agent.service";

const BASE_INPUT: Pick<
  CreateSalesAgentInput,
  "dcId" | "bankName" | "bankAccountNo" | "bankAccountName" | "promptpayId"
> = {
  dcId: "dc-1",
  bankName: "",
  bankAccountNo: "",
  bankAccountName: "",
  promptpayId: "",
};

function makeMockClient(existingUsers: {
  byId?: Record<string, { id: string; role: string }>;
  byPhone?: Record<string, { id: string; role: string }>;
  byEmail?: Record<string, { id: string; role: string }>;
}) {
  const userUpdate = vi.fn().mockResolvedValue({});
  const userCreate = vi.fn().mockResolvedValue({ id: "u-new", role: "SALES_AGENT" });
  const salesAgentCreate = vi.fn().mockResolvedValue({
    id: "sa-new",
    agentCode: "SA-0001",
    status: "ACTIVE",
  });

  const mockTx = {
    user: {
      findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id?: string; phone?: string; email?: string } }) => {
        if (where.id) return existingUsers.byId?.[where.id] ?? null;
        if (where.phone) return existingUsers.byPhone?.[where.phone] ?? null;
        if (where.email) return existingUsers.byEmail?.[where.email] ?? null;
        return null;
      }),
      update: userUpdate,
      create: userCreate,
    },
    salesAgent: {
      findUnique: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      create: salesAgentCreate,
    },
  };

  const client = {
    $transaction: vi.fn().mockImplementation(async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
  } as unknown as PrismaClient;

  return { client, userUpdate, userCreate, salesAgentCreate };
}

describe("createOrEnrollSalesAgent role protection", () => {
  it("blocks enrolling an OWNER matched by phone without mutating role", async () => {
    const { client, userUpdate, salesAgentCreate } = makeMockClient({
      byPhone: { "0812345678": { id: "u-owner", role: "OWNER" } },
    });

    await expect(
      createOrEnrollSalesAgent(
        { ...BASE_INPUT, name: "Test SA", phone: "081-234-5678" },
        "actor-1",
        client
      )
    ).rejects.toThrow(/พนักงาน|โรงงาน|OWNER/);

    expect(userUpdate).not.toHaveBeenCalled();
    expect(salesAgentCreate).not.toHaveBeenCalled();
  });

  it("blocks enrolling ADMIN, PACKER, and FACTORY matched by email or userId", async () => {
    for (const role of ["OWNER", "ADMIN", "PACKER", "FACTORY"]) {
      const byEmail = makeMockClient({
        byEmail: { "staff@steakboss.local": { id: `u-${role}`, role } },
      });
      await expect(
        createOrEnrollSalesAgent(
          { ...BASE_INPUT, name: "Staff", email: "staff@steakboss.local" },
          "actor-1",
          byEmail.client
        )
      ).rejects.toThrow(/พนักงาน|โรงงาน/);
      expect(byEmail.userUpdate).not.toHaveBeenCalled();

      const byId = makeMockClient({
        byId: { [`u-${role}`]: { id: `u-${role}`, role } },
      });
      await expect(
        createOrEnrollSalesAgent(
          { ...BASE_INPUT, userId: `u-${role}` },
          "actor-1",
          byId.client
        )
      ).rejects.toThrow(/พนักงาน|โรงงาน/);
      expect(byId.userUpdate).not.toHaveBeenCalled();
    }
  });

  it("blocks when phone is new but email belongs to a protected staff account", async () => {
    const { client, userUpdate, userCreate, salesAgentCreate } = makeMockClient({
      byEmail: { "isarachootip@gmail.com": { id: "u-isara", role: "OWNER" } },
    });

    await expect(
      createOrEnrollSalesAgent(
        {
          ...BASE_INPUT,
          name: "Isara SA",
          phone: "0899999999",
          email: "isarachootip@gmail.com",
        },
        "actor-1",
        client
      )
    ).rejects.toThrow(/พนักงาน|โรงงาน|OWNER/);

    expect(userUpdate).not.toHaveBeenCalled();
    expect(userCreate).not.toHaveBeenCalled();
    expect(salesAgentCreate).not.toHaveBeenCalled();
  });

  it("still allows promoting an existing CUSTOMER or WHOLESALE user to SALES_AGENT", async () => {
    const { client, userUpdate, salesAgentCreate } = makeMockClient({
      byPhone: { "0811112222": { id: "u-cust", role: "CUSTOMER" } },
    });

    await createOrEnrollSalesAgent(
      { ...BASE_INPUT, name: "Customer A", phone: "0811112222" },
      "actor-1",
      client
    );

    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "u-cust" },
        data: expect.objectContaining({ role: "SALES_AGENT", dcId: "dc-1" }),
      })
    );
    expect(salesAgentCreate).toHaveBeenCalledTimes(1);
  });
});
