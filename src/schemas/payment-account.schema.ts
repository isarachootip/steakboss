import { z } from "zod";
import {
  isValidBankAccountNumber,
  isValidPromptPayNumber,
  PAYMENT_ACCOUNT_TYPES,
} from "@/domain/payment-account";

const paymentAccountBaseSchema = z.object({
  dcId: z.string().trim().min(1).nullable().optional(),
  type: z.enum(PAYMENT_ACCOUNT_TYPES).default("PROMPTPAY"),
  label: z.string().trim().max(80).default(""),
  accountNumber: z.string().trim().min(6, "กรุณากรอกเลขพร้อมเพย์หรือเลขบัญชี").max(40),
  accountName: z.string().trim().min(2, "กรุณากรอกชื่อบัญชี").max(120),
  bankName: z.string().trim().max(80).default(""),
  qrImageUrl: z.string().trim().max(500).default(""),
  isActive: z.boolean().default(false),
  isEnabled: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

function validateAccountRule(
  data: { type: "PROMPTPAY" | "BANK"; accountNumber: string; bankName: string },
  ctx: z.RefinementCtx
) {
  if (data.type === "PROMPTPAY") {
    if (!isValidPromptPayNumber(data.accountNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["accountNumber"],
        message: "เลขพร้อมเพย์ต้องเป็นเบอร์โทร 10 หลัก หรือเลขบัตร/Tax ID 13 หลัก",
      });
    }
    return;
  }
  if (!data.bankName.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["bankName"],
      message: "กรุณาระบุชื่อธนาคาร",
    });
  }
  if (!isValidBankAccountNumber(data.accountNumber)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["accountNumber"],
      message: "เลขที่บัญชีธนาคารต้องมีตัวเลข 6–20 หลัก",
    });
  }
}

export const createPaymentAccountSchema = paymentAccountBaseSchema.superRefine(
  (data, ctx) => validateAccountRule(data, ctx)
);

export const updatePaymentAccountSchema = z
  .object({
    dcId: z.string().trim().min(1).nullable().optional(),
    type: z.enum(PAYMENT_ACCOUNT_TYPES).optional(),
    label: z.string().trim().max(80).optional(),
    accountNumber: z.string().trim().min(6).max(40).optional(),
    accountName: z.string().trim().min(2).max(120).optional(),
    bankName: z.string().trim().max(80).optional(),
    qrImageUrl: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional(),
    isEnabled: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: "ไม่มีข้อมูลที่ต้องการแก้ไข",
  });

export type CreatePaymentAccountInput = z.infer<typeof createPaymentAccountSchema>;
export type UpdatePaymentAccountInput = z.infer<typeof updatePaymentAccountSchema>;
