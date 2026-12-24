import { roundBaht } from "@/domain/money";
import { normalizePhone } from "@/domain/order";

export function formatBaht(amount: number): string {
  const clean = roundBaht(Number(amount || 0));
  const hasDecimals = Math.round(clean * 100) % 100 !== 0;
  return `฿${clean.toLocaleString("th-TH", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTimeTH(value: string | Date): string {
  return new Date(value).toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatPhoneTH(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";

  const digits = normalizePhone(trimmed);
  if (digits.length === 10 && digits.startsWith("0")) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 9 && digits.startsWith("02")) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
  }
  if (digits.length === 9 && digits.startsWith("0")) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return trimmed;
}

export interface ShippingLabelPhoneInput {
  storePhone: string | null | undefined;
  orderPhone: string | null | undefined;
  userPhone?: string | null | undefined;
}

export interface ShippingLabelPhones {
  senderPhone: string;
  recipientPhone: string;
}

export function resolveShippingLabelPhones(
  input: ShippingLabelPhoneInput
): ShippingLabelPhones {
  const rawRecipient = (input.orderPhone ?? "").trim() || (input.userPhone ?? "").trim();
  return {
    senderPhone: formatPhoneTH(input.storePhone),
    recipientPhone: formatPhoneTH(rawRecipient),
  };
}

export const STATUS_BADGE_STYLE: Record<string, string> = {
  PENDING_APPROVAL: "bg-fuchsia-950 text-fuchsia-200 border border-fuchsia-600/60",
  PENDING_PAYMENT: "bg-orange-950 text-orange-200 border border-orange-700/50",
  SLIP_SUBMITTED: "bg-amber-950 text-amber-200 border border-amber-700/50",
  CONFIRMED: "bg-sky-950 text-sky-200 border border-sky-700/50",
  PAID: "bg-blue-950 text-blue-200 border border-blue-700/50",
  PACKING: "bg-yellow-950 text-yellow-200 border border-yellow-700/50",
  SHIPPED: "bg-purple-950 text-purple-200 border border-purple-700/50",
  DELIVERED: "bg-emerald-950 text-emerald-200 border border-emerald-700/50",
  CANCELLED: "bg-neutral-800 text-neutral-300 border border-neutral-700",
};
