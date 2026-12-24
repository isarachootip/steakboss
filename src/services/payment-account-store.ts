import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import {
  DEFAULT_PAYMENT_ACCOUNT,
  isPaymentAccountType,
  resolveActivePaymentAccount,
  toSlipReceivers,
  type PaymentAccountInfo,
} from "@/domain/payment-account";
import type { ExpectedPromptPayReceiver } from "@/domain/slip-verifier";

export type PaymentAccountTx = Prisma.TransactionClient | PrismaClient;

export interface RawPaymentAccountRow {
  id: string;
  dcId?: string | null;
  type: string;
  label: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  qrImageUrl: string;
  isActive: boolean;
  isEnabled: boolean;
  sortOrder: number;
}

export function mapPaymentAccountRow(row: RawPaymentAccountRow): PaymentAccountInfo {
  return {
    id: row.id,
    dcId: row.dcId ?? null,
    type: isPaymentAccountType(row.type) ? row.type : "PROMPTPAY",
    label: row.label,
    accountNumber: row.accountNumber,
    accountName: row.accountName,
    bankName: row.bankName,
    qrImageUrl: row.qrImageUrl,
    isActive: row.isActive,
    isEnabled: row.isEnabled,
    sortOrder: row.sortOrder,
  };
}

export async function listPaymentAccounts(
  client: PrismaClient = db,
  dcId?: string | null,
  options?: { fallbackGlobal?: boolean }
): Promise<PaymentAccountInfo[]> {
  if (!client.paymentAccount) return [];
  await ensureDefaultPaymentAccounts(client);
  const rows = await client.paymentAccount.findMany({
    where: dcId ? { dcId } : undefined,
    orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
  });
  if (dcId && rows.length === 0 && options?.fallbackGlobal !== false) {
    const fallback = await client.paymentAccount.findMany({
      orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return fallback.map(mapPaymentAccountRow);
  }
  return rows.map(mapPaymentAccountRow);
}

export async function getActivePaymentAccount(
  client: PrismaClient = db,
  dcId?: string | null
): Promise<PaymentAccountInfo> {
  const [accounts, setting] = await Promise.all([
    listPaymentAccounts(client, dcId),
    client.storeSetting?.findUnique({ where: { id: "default" } }) ?? Promise.resolve(null),
  ]);
  return resolveActivePaymentAccount(accounts, setting ?? undefined);
}

export async function getSlipVerificationReceivers(
  client: PrismaClient = db,
  dcId?: string | null
): Promise<ExpectedPromptPayReceiver[]> {
  const [accounts, setting] = await Promise.all([
    listPaymentAccounts(client, dcId),
    client.storeSetting?.findUnique({ where: { id: "default" } }) ?? Promise.resolve(null),
  ]);
  return toSlipReceivers(accounts, setting ?? undefined);
}

export async function syncActiveToStoreSetting(
  tx: PaymentAccountTx,
  account: Pick<PaymentAccountInfo, "accountNumber" | "accountName">
): Promise<void> {
  await tx.storeSetting.upsert({
    where: { id: "default" },
    update: {
      promptpayId: account.accountNumber,
      promptpayName: account.accountName,
    },
    create: {
      id: "default",
      promptpayId: account.accountNumber,
      promptpayName: account.accountName,
    },
  });
}

export async function ensureDefaultPaymentAccounts(
  client: PrismaClient = db
): Promise<void> {
  const count = await client.paymentAccount.count();
  if (count > 0) return;

  const setting = await client.storeSetting.findUnique({ where: { id: "default" } });
  const defaults = [
    {
      ...DEFAULT_PAYMENT_ACCOUNT,
      isActive: true,
      isEnabled: true,
      sortOrder: 0,
    },
    {
      type: "PROMPTPAY",
      label: "พร้อมเพย์ วรัป เจริญโพธิ์",
      accountNumber: "0932896292",
      accountName: "วรัป เจริญโพธิ์",
      bankName: "",
      qrImageUrl: "",
      isActive: false,
      isEnabled: true,
      sortOrder: 1,
    },
  ];

  const legacyId = setting?.promptpayId?.trim() ?? "";
  const legacyName = setting?.promptpayName?.trim() ?? "";
  if (legacyId && !["0812345678", "0932896292", "0636395619"].includes(legacyId)) {
    defaults.push({
      type: "PROMPTPAY",
      label: legacyName ? `พร้อมเพย์ ${legacyName}` : "พร้อมเพย์ร้าน",
      accountNumber: legacyId,
      accountName: legacyName || "บัญชีพร้อมเพย์",
      bankName: "",
      qrImageUrl: "",
      isActive: false,
      isEnabled: true,
      sortOrder: 2,
    });
  }

  await client.$transaction(async (tx) => {
    const insideCount = await tx.paymentAccount.count();
    if (insideCount > 0) return;
    for (const acc of defaults) {
      await tx.paymentAccount.create({ data: acc });
    }
    await syncActiveToStoreSetting(tx, defaults[0]!);
  });
}

export async function replacePaymentAccountsInTx(
  tx: PaymentAccountTx,
  accounts: Array<{
    type: string;
    label: string;
    accountNumber: string;
    accountName: string;
    bankName: string;
    qrImageUrl: string;
    isActive: boolean;
    isEnabled: boolean;
    sortOrder: number;
  }>
): Promise<void> {
  if (accounts.length === 0) return;
  await tx.paymentAccount.deleteMany({});
  let hasActive = false;
  for (let i = 0; i < accounts.length; i++) {
    const acc = accounts[i]!;
    const active = acc.isActive && !hasActive;
    if (active) hasActive = true;
    await tx.paymentAccount.create({
      data: {
        ...acc,
        isActive: active,
        isEnabled: active ? true : acc.isEnabled,
        sortOrder: acc.sortOrder ?? i,
      },
    });
  }
  const activeAcc = accounts.find((a) => a.isActive) ?? accounts[0]!;
  if (!hasActive) {
    const first = await tx.paymentAccount.findFirst({ orderBy: { sortOrder: "asc" } });
    if (first) {
      await tx.paymentAccount.update({ where: { id: first.id }, data: { isActive: true, isEnabled: true } });
    }
  }
  await syncActiveToStoreSetting(tx, activeAcc);
}
