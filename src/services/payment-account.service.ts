import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import {
  isPaymentAccountType,
  normalizeAccountNumber,
  type PaymentAccountInfo,
} from "@/domain/payment-account";
import {
  createPaymentAccountSchema,
  type CreatePaymentAccountInput,
  type UpdatePaymentAccountInput,
} from "@/schemas/payment-account.schema";
import {
  ensureDefaultPaymentAccounts,
  mapPaymentAccountRow,
  syncActiveToStoreSetting,
} from "./payment-account-store";

export {
  ensureDefaultPaymentAccounts,
  getActivePaymentAccount,
  getSlipVerificationReceivers,
  listPaymentAccounts,
} from "./payment-account-store";

export async function createPaymentAccount(
  input: CreatePaymentAccountInput,
  client: PrismaClient = db
): Promise<PaymentAccountInfo> {
  await ensureDefaultPaymentAccounts(client);
  const normalizedNumber =
    input.type === "PROMPTPAY" ? normalizeAccountNumber(input.accountNumber) : input.accountNumber.trim();
  const label =
    input.label.trim() ||
    (input.type === "BANK"
      ? `${input.bankName.trim()} · ${input.accountName.trim()}`
      : `พร้อมเพย์ ${input.accountName.trim()}`);
  const targetDcId = input.dcId ?? null;

  const created = await client.$transaction(async (tx) => {
    const scopeWhere = targetDcId ? { dcId: targetDcId } : undefined;
    const existingCount = await tx.paymentAccount.count({ where: scopeWhere });
    const shouldActivate = input.isActive || existingCount === 0;
    if (shouldActivate) {
      await tx.paymentAccount.updateMany({
        where: { isActive: true, ...(targetDcId ? { dcId: targetDcId } : {}) },
        data: { isActive: false },
      });
    }
    const row = await tx.paymentAccount.create({
      data: {
        dcId: targetDcId,
        type: input.type,
        label,
        accountNumber: normalizedNumber,
        accountName: input.accountName.trim(),
        bankName: input.type === "BANK" ? input.bankName.trim() : "",
        qrImageUrl: input.qrImageUrl.trim(),
        isActive: shouldActivate,
        isEnabled: shouldActivate ? true : input.isEnabled,
        sortOrder: input.sortOrder ?? existingCount,
      },
    });
    if (shouldActivate && !targetDcId) await syncActiveToStoreSetting(tx, row);
    return row;
  });

  return mapPaymentAccountRow(created);
}

export async function updatePaymentAccount(
  id: string,
  input: UpdatePaymentAccountInput,
  client: PrismaClient = db
): Promise<PaymentAccountInfo> {
  const existing = await client.paymentAccount.findUnique({ where: { id } });
  if (!existing) throw new Error("ไม่พบบัญชีรับเงินที่ต้องการแก้ไข");

  const nextType = input.type ?? (isPaymentAccountType(existing.type) ? existing.type : "PROMPTPAY");
  const nextNumberRaw = input.accountNumber ?? existing.accountNumber;
  const nextBankName = nextType === "BANK" ? (input.bankName ?? existing.bankName).trim() : "";
  const nextName = (input.accountName ?? existing.accountName).trim();
  const nextDcId = input.dcId !== undefined ? input.dcId : existing.dcId;

  const validated = createPaymentAccountSchema.safeParse({
    dcId: nextDcId,
    type: nextType,
    label: input.label ?? existing.label,
    accountNumber: nextNumberRaw,
    accountName: nextName,
    bankName: nextBankName,
    qrImageUrl: input.qrImageUrl ?? existing.qrImageUrl,
    isActive: input.isActive ?? existing.isActive,
    isEnabled: input.isEnabled ?? existing.isEnabled,
    sortOrder: input.sortOrder ?? existing.sortOrder,
  });
  if (!validated.success) {
    throw new Error(validated.error.issues[0]?.message ?? "ข้อมูลบัญชีรับเงินไม่ถูกต้อง");
  }

  const willBeActive = input.isActive ?? existing.isActive;
  if (existing.isActive && input.isActive === false) {
    throw new Error("กรุณาเลือกบัญชีอื่นเป็นบัญชีหลักแทนการปิดบัญชีหลักปัจจุบัน");
  }
  if (willBeActive && input.isEnabled === false) {
    throw new Error("ไม่สามารถปิดรับตรวจสลิปของบัญชีหลักที่กำลังใช้งานอยู่ได้");
  }

  const normalizedNumber =
    nextType === "PROMPTPAY" ? normalizeAccountNumber(nextNumberRaw) : nextNumberRaw.trim();

  const updated = await client.$transaction(async (tx) => {
    if (input.isActive === true) {
      await tx.paymentAccount.updateMany({
        where: { isActive: true, id: { not: id }, ...(nextDcId ? { dcId: nextDcId } : {}) },
        data: { isActive: false },
      });
    }
    const row = await tx.paymentAccount.update({
      where: { id },
      data: {
        dcId: nextDcId,
        type: nextType,
        label: (input.label ?? existing.label).trim(),
        accountNumber: normalizedNumber,
        accountName: nextName,
        bankName: nextBankName,
        qrImageUrl: (input.qrImageUrl ?? existing.qrImageUrl).trim(),
        isActive: willBeActive,
        isEnabled: willBeActive ? true : (input.isEnabled ?? existing.isEnabled),
        sortOrder: input.sortOrder ?? existing.sortOrder,
      },
    });
    if (row.isActive && !row.dcId) await syncActiveToStoreSetting(tx, row);
    return row;
  });

  return mapPaymentAccountRow(updated);
}

export async function deletePaymentAccount(
  id: string,
  client: PrismaClient = db
): Promise<{ deletedId: string; nextActiveId: string | null }> {
  return client.$transaction(async (tx) => {
    const all = await tx.paymentAccount.findMany({
      orderBy: [{ isEnabled: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    });
    const target = all.find((acc) => acc.id === id);
    if (!target) throw new Error("ไม่พบบัญชีรับเงินที่ต้องการลบ");
    if (all.length <= 1) throw new Error("ต้องมีบัญชีรับเงินอย่างน้อย 1 บัญชีในระบบ");

    await tx.paymentAccount.delete({ where: { id } });

    let nextActiveId: string | null = null;
    if (target.isActive) {
      const replacement = all.find((acc) => acc.id !== id && acc.dcId === target.dcId) ?? all.find((acc) => acc.id !== id);
      if (replacement) {
        const promoted = await tx.paymentAccount.update({
          where: { id: replacement.id },
          data: { isActive: true, isEnabled: true },
        });
        if (!promoted.dcId) await syncActiveToStoreSetting(tx, promoted);
        nextActiveId = promoted.id;
      }
    }

    return { deletedId: id, nextActiveId };
  });
}
