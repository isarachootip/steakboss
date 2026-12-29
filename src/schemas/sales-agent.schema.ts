import { z } from "zod";
import { SALES_AGENT_STATUSES } from "@/domain/sales-agent";

export const createSalesAgentSchema = z.object({
  userId: z.string().min(1).optional(),
  name: z.string().trim().min(2, "กรุณาระบุชื่อตัวแทนขาย").max(100).optional(),
  phone: z.string().trim().min(9, "กรุณาระบุเบอร์โทรศัพท์ให้ถูกต้อง").max(20).optional(),
  email: z.string().trim().email("อีเมลไม่ถูกต้อง").optional().or(z.literal("")),
  password: z
    .string()
    .min(6, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร")
    .max(100)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : undefined)),
  dcId: z.string().min(1, "กรุณาเลือกศูนย์กระจายสินค้า (DC)").optional(),
  agentCode: z.string().trim().max(30).optional(),
  bankName: z.string().trim().max(80).default(""),
  bankAccountNo: z.string().trim().max(40).default(""),
  bankAccountName: z.string().trim().max(120).default(""),
  promptpayId: z.string().trim().max(30).default(""),
  annualQuotaBaht: z.number().min(0).max(1_000_000).optional(),
  canBuyWholesale: z.boolean().optional(),
  status: z.enum(SALES_AGENT_STATUSES).optional(),
});

export const updateSalesAgentSchema = z.object({
  dcId: z.string().min(1).optional(),
  email: z.string().trim().email("อีเมลไม่ถูกต้อง").optional().or(z.literal("")),
  password: z
    .string()
    .min(6, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร")
    .max(100)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : undefined)),
  status: z.enum(SALES_AGENT_STATUSES).optional(),
  bankName: z.string().trim().max(80).optional(),
  bankAccountNo: z.string().trim().max(40).optional(),
  bankAccountName: z.string().trim().max(120).optional(),
  promptpayId: z.string().trim().max(30).optional(),
  annualQuotaBaht: z.number().min(0).max(1_000_000).optional(),
  canBuyWholesale: z.boolean().optional(),
  renewCycle: z.boolean().optional(),
});

export const bindReferralSchema = z.object({
  agentCode: z.string().trim().min(2, "กรุณาระบุรหัสตัวแทนขาย").max(30),
});

export const reassignCustomerAgentSchema = z.object({
  customerUserId: z.string().min(1),
  agentId: z.string().min(1).nullable(),
});

export const saAssistedOrderSchema = z.object({
  customerName: z.string().trim().min(2, "กรุณากรอกชื่อลูกค้า").max(120),
  customerPhone: z.string().trim().min(9, "กรุณากรอกเบอร์โทรลูกค้าให้ถูกต้อง").max(20),
  customerEmail: z.string().trim().email().optional().or(z.literal("")).default(""),
  deliveryMethod: z.enum(["COLD_CHAIN", "FACTORY_PICKUP"]).default("COLD_CHAIN"),
  postalCode: z.string().trim().max(10).default(""),
  addressText: z.string().trim().max(500).default(""),
  note: z.string().trim().max(500).default(""),
  couponCode: z.string().trim().max(40).default(""),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(999),
        promotionId: z.string().min(1).optional(),
      })
    )
    .min(1, "กรุณาเลือกสินค้าอย่างน้อย 1 รายการ"),
});

export const createPayoutBatchSchema = z.object({
  dcId: z.string().min(1).optional(),
  agentId: z.string().min(1).optional(),
  periodLabel: z.string().trim().min(2, "กรุณาระบุชื่อรอบจ่าย เช่น รอบ 1-15 ธ.ค. 69").max(80),
  note: z.string().trim().max(300).default(""),
});

export const markPayoutPaidSchema = z.object({
  slipUrl: z.string().trim().min(1, "กรุณาแนบสลิปการโอนเงิน").max(2_000_000),
  transferRef: z.string().trim().max(80).default(""),
  note: z.string().trim().max(300).optional(),
});

export type CreateSalesAgentInput = z.infer<typeof createSalesAgentSchema>;
export type UpdateSalesAgentInput = z.infer<typeof updateSalesAgentSchema>;
export type SaAssistedOrderInput = z.infer<typeof saAssistedOrderSchema>;
export type CreatePayoutBatchInput = z.infer<typeof createPayoutBatchSchema>;
export type MarkPayoutPaidInput = z.infer<typeof markPayoutPaidSchema>;
