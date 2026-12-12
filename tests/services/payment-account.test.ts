import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createPaymentAccount,
  deletePaymentAccount,
  getActivePaymentAccount,
  getSlipVerificationReceivers,
  listPaymentAccounts,
  updatePaymentAccount,
} from "@/services/payment-account.service";
import { buildPromptPayOrderFlexMessage } from "@/services/adapters/line-flex";

interface Row {
  id: string;
  type: string;
  label: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  qrImageUrl: string;
  isActive: boolean;
  isEnabled: boolean;
  sortOrder: number;
  createdAt: Date;
}

function createFakePrisma() {
  let seq = 1;
  const rows: Row[] = [];
  let setting: { id: string; promptpayId: string; promptpayName: string } | null = null;

  const client = {
    paymentAccount: {
      count: async () => rows.length,
      findMany: async () =>
        [...rows].sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.sortOrder - b.sortOrder),
      findUnique: async ({ where }: { where: { id: string } }) =>
        rows.find((r) => r.id === where.id) ?? null,
      create: async ({ data }: { data: Omit<Row, "id" | "createdAt"> }) => {
        const row: Row = { ...data, id: `acc-${seq++}`, createdAt: new Date(seq * 1000) };
        rows.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
        const idx = rows.findIndex((r) => r.id === where.id);
        if (idx < 0) throw new Error("Not found");
        rows[idx] = { ...rows[idx]!, ...data };
        return rows[idx]!;
      },
      updateMany: async ({ where, data }: { where?: { isActive?: boolean; id?: { not?: string } }; data: Partial<Row> }) => {
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i]!;
          if (where?.isActive !== undefined && r.isActive !== where.isActive) continue;
          if (where?.id?.not && r.id === where.id.not) continue;
          rows[i] = { ...r, ...data };
        }
        return { count: rows.length };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = rows.findIndex((r) => r.id === where.id);
        const [removed] = rows.splice(idx, 1);
        return removed;
      },
    },
    storeSetting: {
      findUnique: async () => setting,
      upsert: async ({ update, create }: { update: Partial<NonNullable<typeof setting>>; create: NonNullable<typeof setting> }) => {
        setting = setting ? { ...setting, ...update } : { ...create };
        return setting;
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(client),
  };

  return { client: client as unknown as PrismaClient, getSetting: () => setting };
}

describe("payment-account service", () => {
  it("bootstraps Isara PromptPay (0636395619) as active and keeps Warap as backup", async () => {
    const { client, getSetting } = createFakePrisma();
    const accounts = await listPaymentAccounts(client);

    expect(accounts).toHaveLength(2);
    expect(accounts[0]?.accountNumber).toBe("0636395619");
    expect(accounts[0]?.accountName).toBe("อิศระ ชูทิพย์");
    expect(accounts[0]?.isActive).toBe(true);
    expect(accounts[1]?.accountNumber).toBe("0932896292");
    expect(accounts[1]?.isActive).toBe(false);
    expect(getSetting()?.promptpayId).toBe("0636395619");
    expect(getSetting()?.promptpayName).toBe("อิศระ ชูทิพย์");
  });

  it("adds a bank account, switches active account, syncs StoreSetting, and protects deletion rules", async () => {
    const { client, getSetting } = createFakePrisma();
    await listPaymentAccounts(client);

    const kbank = await createPaymentAccount(
      {
        type: "BANK",
        label: "กสิกรไทย อิศระ",
        bankName: "ธนาคารกสิกรไทย (KBANK)",
        accountNumber: "123-4-56789-0",
        accountName: "อิศระ ชูทิพย์",
        qrImageUrl: "",
        isActive: true,
        isEnabled: true,
      },
      client
    );
    expect(kbank.isActive).toBe(true);
    expect(getSetting()?.promptpayId).toBe("123-4-56789-0");

    const active = await getActivePaymentAccount(client);
    expect(active.id).toBe(kbank.id);
    expect(active.type).toBe("BANK");

    // Cannot disable active account's slip verification
    await expect(updatePaymentAccount(kbank.id, { isEnabled: false }, client)).rejects.toThrow(
      "ไม่สามารถปิดรับตรวจสลิปของบัญชีหลัก"
    );

    // Slip receivers include active bank + enabled backup PromptPay accounts
    const receivers = await getSlipVerificationReceivers(client);
    expect(receivers.map((r) => r.promptpayId)).toContain("123-4-56789-0");
    expect(receivers.map((r) => r.promptpayId)).toContain("0636395619");

    // Deleting active account promotes next available account and syncs StoreSetting
    const delRes = await deletePaymentAccount(kbank.id, client);
    expect(delRes.nextActiveId).toBeTruthy();
    const afterDel = await getActivePaymentAccount(client);
    expect(afterDel.accountNumber).toBe("0636395619");
    expect(getSetting()?.promptpayId).toBe("0636395619");
  });

  it("renders LINE Flex payment bubble for both PromptPay and Bank Transfer accounts", () => {
    const ppFlex = buildPromptPayOrderFlexMessage({
      orderNo: "SB261212-ABCD",
      totalBaht: 590,
      accountType: "PROMPTPAY",
      promptpayId: "0636395619",
      promptpayName: "อิศระ ชูทิพย์",
      qrImageUrl: "https://example.com/qr.png",
      payUrl: "https://example.com/pay",
      trackUrl: "https://example.com/track",
    });
    expect(JSON.stringify(ppFlex)).toContain("พร้อมเพย์: 0636395619");
    expect(JSON.stringify(ppFlex)).toContain("อิศระ ชูทิพย์");

    const bankFlex = buildPromptPayOrderFlexMessage({
      orderNo: "SB261212-WXYZ",
      totalBaht: 1200,
      accountType: "BANK",
      bankName: "ธนาคารกสิกรไทย (KBANK)",
      promptpayId: "123-4-56789-0",
      promptpayName: "อิศระ ชูทิพย์",
      qrImageUrl: "",
      payUrl: "https://example.com/pay",
      trackUrl: "https://example.com/track",
    });
    expect(JSON.stringify(bankFlex)).toContain("ธนาคาร: ธนาคารกสิกรไทย (KBANK)");
    expect(JSON.stringify(bankFlex)).toContain("เลขบัญชี: 123-4-56789-0");
    expect(JSON.stringify(bankFlex)).not.toContain('"hero"');
  });
});
