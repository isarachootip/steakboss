import { z } from "zod";
import { EXPENSE_CATEGORIES } from "@/domain/expense";
import { roundBaht } from "@/domain/money";

export const createOperatingExpenseSchema = z.object({
  expenseDate: z
    .string()
    .trim()
    .min(1, "กรุณาระบุวันที่เกิดค่าใช้จ่าย")
    .refine((val) => !Number.isNaN(Date.parse(val)), "รูปแบบวันที่ไม่ถูกต้อง")
    .transform((val) => new Date(val)),
  category: z.enum(EXPENSE_CATEGORIES),
  title: z.string().trim().min(1, "กรุณาระบุรายการค่าใช้จ่าย").max(160),
  vendorName: z.string().trim().max(120).optional().default(""),
  amountBaht: z
    .number()
    .positive("จำนวนเงินต้องมากกว่า 0 บาท")
    .max(10_000_000)
    .transform((n) => roundBaht(n)),
  receiptNo: z.string().trim().max(80).optional().default(""),
  note: z.string().trim().max(500).optional().default(""),
});

export type CreateOperatingExpenseInput = z.infer<typeof createOperatingExpenseSchema>;
