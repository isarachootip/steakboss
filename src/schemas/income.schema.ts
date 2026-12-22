import { z } from "zod";
import { INCOME_CATEGORIES } from "@/domain/cashflow";
import { roundBaht } from "@/domain/money";

export const createOperatingIncomeSchema = z.object({
  incomeDate: z
    .string()
    .trim()
    .min(1, "กรุณาระบุวันที่รับเงิน")
    .refine((val) => !Number.isNaN(Date.parse(val)), "รูปแบบวันที่ไม่ถูกต้อง")
    .transform((val) => new Date(val)),
  category: z.enum(INCOME_CATEGORIES),
  title: z.string().trim().min(1, "กรุณาระบุรายการรายรับ").max(160),
  payerName: z.string().trim().max(120).optional().default(""),
  amountBaht: z
    .number()
    .positive("จำนวนเงินต้องมากกว่า 0 บาท")
    .max(10_000_000)
    .transform((n) => roundBaht(n)),
  referenceNo: z.string().trim().max(80).optional().default(""),
  note: z.string().trim().max(500).optional().default(""),
});

export type CreateOperatingIncomeInput = z.infer<typeof createOperatingIncomeSchema>;
