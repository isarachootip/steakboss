import type { ExpectedPromptPayReceiver } from "./slip-verifier";

export const PAYMENT_ACCOUNT_TYPES = ["PROMPTPAY", "BANK"] as const;
export type PaymentAccountType = (typeof PAYMENT_ACCOUNT_TYPES)[number];

export interface PaymentAccountInfo {
  id: string;
  dcId?: string | null;
  type: PaymentAccountType;
  label: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  qrImageUrl: string;
  isActive: boolean;
  isEnabled: boolean;
  sortOrder: number;
}

export const DEFAULT_PAYMENT_ACCOUNT: Omit<PaymentAccountInfo, "id" | "isActive" | "isEnabled" | "sortOrder"> = {
  type: "PROMPTPAY",
  label: "พร้อมเพย์ อิศระ ชูทิพย์",
  accountNumber: "0636395619",
  accountName: "อิศระ ชูทิพย์",
  bankName: "",
  qrImageUrl: "",
};

export function isPaymentAccountType(val: string): val is PaymentAccountType {
  return val === "PROMPTPAY" || val === "BANK";
}

export function normalizeAccountNumber(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function isValidPromptPayNumber(raw: string): boolean {
  const digits = normalizeAccountNumber(raw);
  if (digits.length === 13) return true;
  if (digits.length === 10 && digits.startsWith("0")) return true;
  if (digits.length === 11 && digits.startsWith("66")) return true;
  return false;
}

export function isValidBankAccountNumber(raw: string): boolean {
  const digits = normalizeAccountNumber(raw);
  return digits.length >= 6 && digits.length <= 20;
}

export function formatAccountDisplayTitle(
  account: Pick<PaymentAccountInfo, "type" | "label" | "bankName" | "accountName">
): string {
  if (account.label.trim()) return account.label.trim();
  if (account.type === "BANK") {
    return [account.bankName.trim(), account.accountName.trim()].filter(Boolean).join(" · ") || "บัญชีธนาคาร";
  }
  return `พร้อมเพย์ ${account.accountName.trim()}`.trim();
}

export function buildPaymentInstructionText(
  account: Pick<PaymentAccountInfo, "type" | "accountNumber" | "accountName" | "bankName">
): string {
  if (account.type === "BANK") {
    const bankPrefix = account.bankName.trim() ? `${account.bankName.trim()} ` : "บัญชีธนาคาร ";
    return `${bankPrefix}เลขที่ ${account.accountNumber} (${account.accountName})`;
  }
  return `QR พร้อมเพย์ ${account.accountNumber} (${account.accountName})`;
}

export function resolveActivePaymentAccount(
  accounts: PaymentAccountInfo[],
  fallback?: { promptpayId?: string | null; promptpayName?: string | null }
): PaymentAccountInfo {
  const sorted = [...accounts].sort((a, b) => a.sortOrder - b.sortOrder);
  const active = sorted.find((acc) => acc.isActive);
  if (active) return active;

  const firstEnabled = sorted.find((acc) => acc.isEnabled);
  if (firstEnabled) return firstEnabled;

  if (sorted.length > 0) return sorted[0]!;

  const fallbackId = fallback?.promptpayId?.trim();
  const fallbackName = fallback?.promptpayName?.trim();
  if (fallbackId) {
    return {
      id: "fallback-setting",
      type: "PROMPTPAY",
      label: fallbackName ? `พร้อมเพย์ ${fallbackName}` : "พร้อมเพย์ร้าน",
      accountNumber: fallbackId,
      accountName: fallbackName || DEFAULT_PAYMENT_ACCOUNT.accountName,
      bankName: "",
      qrImageUrl: "",
      isActive: true,
      isEnabled: true,
      sortOrder: 0,
    };
  }

  return {
    id: "default-isara",
    ...DEFAULT_PAYMENT_ACCOUNT,
    isActive: true,
    isEnabled: true,
    sortOrder: 0,
  };
}

export function toSlipReceivers(
  accounts: PaymentAccountInfo[],
  fallback?: { promptpayId?: string | null; promptpayName?: string | null }
): ExpectedPromptPayReceiver[] {
  const active = resolveActivePaymentAccount(accounts, fallback);
  const allowed = accounts.filter((acc) => acc.isActive || acc.isEnabled);
  const ordered = [active, ...allowed.filter((acc) => acc.id !== active.id)];

  const seen = new Set<string>();
  const result: ExpectedPromptPayReceiver[] = [];
  for (const acc of ordered) {
    const key = `${normalizeAccountNumber(acc.accountNumber)}|${acc.accountName.trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      promptpayId: acc.accountNumber,
      promptpayName: acc.accountName,
    });
  }
  return result;
}
