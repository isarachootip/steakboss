import { describe, expect, it } from "vitest";
import {
  buildPaymentInstructionText,
  DEFAULT_PAYMENT_ACCOUNT,
  isValidBankAccountNumber,
  isValidPromptPayNumber,
  normalizeAccountNumber,
  resolveActivePaymentAccount,
  toSlipReceivers,
  type PaymentAccountInfo,
} from "@/domain/payment-account";
import { createPaymentAccountSchema } from "@/schemas/payment-account.schema";

const isaraAcc: PaymentAccountInfo = {
  id: "acc-isara",
  type: "PROMPTPAY",
  label: "พร้อมเพย์ อิศระ ชูทิพย์",
  accountNumber: "0636395619",
  accountName: "อิศระ ชูทิพย์",
  bankName: "",
  qrImageUrl: "",
  isActive: true,
  isEnabled: true,
  sortOrder: 0,
};

const kbankAcc: PaymentAccountInfo = {
  id: "acc-kbank",
  type: "BANK",
  label: "กสิกรไทย ร้าน",
  accountNumber: "123-4-56789-0",
  accountName: "อิศระ ชูทิพย์",
  bankName: "ธนาคารกสิกรไทย",
  qrImageUrl: "",
  isActive: false,
  isEnabled: true,
  sortOrder: 1,
};

const disabledAcc: PaymentAccountInfo = {
  id: "acc-old",
  type: "PROMPTPAY",
  label: "พร้อมเพย์เก่า",
  accountNumber: "0932896292",
  accountName: "วรัป เจริญโพธิ์",
  bankName: "",
  qrImageUrl: "",
  isActive: false,
  isEnabled: false,
  sortOrder: 2,
};

describe("payment-account domain", () => {
  it("normalizes and validates PromptPay and bank account numbers", () => {
    expect(normalizeAccountNumber("063-639-5619")).toBe("0636395619");
    expect(isValidPromptPayNumber("0636395619")).toBe(true);
    expect(isValidPromptPayNumber("063-639-5619")).toBe(true);
    expect(isValidPromptPayNumber("1234567890123")).toBe(true);
    expect(isValidPromptPayNumber("66636395619")).toBe(true);
    expect(isValidPromptPayNumber("12345")).toBe(false);

    expect(isValidBankAccountNumber("123-4-56789-0")).toBe(true);
    expect(isValidBankAccountNumber("12345")).toBe(false);
  });

  it("resolves active account with fallback to enabled or StoreSetting", () => {
    expect(resolveActivePaymentAccount([kbankAcc, isaraAcc]).id).toBe("acc-isara");
    expect(resolveActivePaymentAccount([kbankAcc, disabledAcc]).id).toBe("acc-kbank");

    const fallback = resolveActivePaymentAccount([], {
      promptpayId: "0636395619",
      promptpayName: "อิศระ ชูทิพย์",
    });
    expect(fallback.accountNumber).toBe("0636395619");
    expect(fallback.accountName).toBe("อิศระ ชูทิพย์");
    expect(fallback.type).toBe("PROMPTPAY");

    const defaultAcc = resolveActivePaymentAccount([]);
    expect(defaultAcc.accountNumber).toBe(DEFAULT_PAYMENT_ACCOUNT.accountNumber);
    expect(defaultAcc.accountName).toBe(DEFAULT_PAYMENT_ACCOUNT.accountName);
  });

  it("builds human-readable payment instructions for PromptPay and Bank accounts", () => {
    const ppText = buildPaymentInstructionText(isaraAcc);
    expect(ppText).toContain("พร้อมเพย์");
    expect(ppText).toContain("0636395619");
    expect(ppText).toContain("อิศระ ชูทิพย์");

    const bankText = buildPaymentInstructionText(kbankAcc);
    expect(bankText).toContain("ธนาคารกสิกรไทย");
    expect(bankText).toContain("123-4-56789-0");
    expect(bankText).toContain("อิศระ ชูทิพย์");
  });

  it("returns active and enabled accounts as slip verification receivers while excluding disabled", () => {
    const receivers = toSlipReceivers([disabledAcc, kbankAcc, isaraAcc]);
    expect(receivers).toHaveLength(2);
    expect(receivers[0]).toEqual({
      promptpayId: "0636395619",
      promptpayName: "อิศระ ชูทิพย์",
    });
    expect(receivers[1]).toEqual({
      promptpayId: "123-4-56789-0",
      promptpayName: "อิศระ ชูทิพย์",
    });
  });

  it("validates PromptPay and Bank account payloads with Zod schema", () => {
    const validPp = createPaymentAccountSchema.safeParse({
      type: "PROMPTPAY",
      label: "พร้อมเพย์ อิศระ",
      accountNumber: "0636395619",
      accountName: "อิศระ ชูทิพย์",
      isActive: true,
    });
    expect(validPp.success).toBe(true);

    const invalidPp = createPaymentAccountSchema.safeParse({
      type: "PROMPTPAY",
      accountNumber: "123456",
      accountName: "อิศระ ชูทิพย์",
    });
    expect(invalidPp.success).toBe(false);

    const missingBankName = createPaymentAccountSchema.safeParse({
      type: "BANK",
      accountNumber: "123-4-56789-0",
      accountName: "อิศระ ชูทิพย์",
      bankName: "",
    });
    expect(missingBankName.success).toBe(false);

    const validBank = createPaymentAccountSchema.safeParse({
      type: "BANK",
      bankName: "ธนาคารกสิกรไทย",
      accountNumber: "123-4-56789-0",
      accountName: "อิศระ ชูทิพย์",
    });
    expect(validBank.success).toBe(true);
  });
});
