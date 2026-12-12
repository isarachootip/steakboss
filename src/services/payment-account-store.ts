import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import {
  DEFAULT_PAYMENT_ACCOUNT,
  isPaymentAccountType,
  type PaymentAccountInfo,
} from "@/domain/payment-account";

export type PaymentAccountTx = Prisma.TransactionClient | PrismaClient;

export interface RawPaymentAccountRow {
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
}

export function mapPaymentAccountRow(row: RawPaymentAccountRow): PaymentAccountInfo {
  return {
    id: row.id,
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
