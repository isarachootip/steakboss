import { z } from "zod";

export const FACTORY_PO_STATUSES = [
  "PENDING",
  "ACCEPTED",
  "PRODUCING",
  "DISPATCHED",
] as const;
export type FactoryPoStatus = (typeof FACTORY_PO_STATUSES)[number];

export const FACTORY_PO_STATUS_LABELS: Record<FactoryPoStatus, string> = {
  PENDING: "รอโรงงานรับงาน",
  ACCEPTED: "โรงงานยืนยันรับออเดอร์",
  PRODUCING: "กำลังผลิต / แพ็คแช่แข็ง",
  DISPATCHED: "จัดส่งออกจากโรงงานแล้ว",
};

export const createDcSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "กรุณาระบุรหัส DC เช่น DC-BKK")
    .max(30)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9-]/g, "")),
  name: z.string().trim().min(2, "กรุณาระบุชื่อศูนย์กระจายสินค้า").max(120),
  phone: z.string().trim().max(30).default(""),
  address: z.string().trim().max(300).default(""),
  lineOaUrl: z.string().trim().max(250).default(""),
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export const updateDcSchema = createDcSchema.partial();

export const adjustDcStockSchema = z.object({
  productId: z.string().min(1),
  deltaQty: z.number().int().refine((v) => v !== 0, "จำนวนปรับสต็อกต้องไม่เป็น 0"),
  reason: z.string().trim().min(2, "กรุณาระบุเหตุผลการปรับสต็อก").max(200),
});

export const createFactorySchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "กรุณาระบุรหัสโรงงาน เช่น FAC-AT")
    .max(30)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9-]/g, "")),
  name: z.string().trim().min(2, "กรุณาระบุชื่อโรงงาน").max(120),
  contactName: z.string().trim().max(100).default(""),
  phone: z.string().trim().max(30).default(""),
  address: z.string().trim().max(300).default(""),
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export const updateFactorySchema = createFactorySchema.partial();

export const createFactoryStaffSchema = z.object({
  factoryId: z.string().min(1),
  name: z.string().trim().min(2, "กรุณาระบุชื่อผู้ใช้งานโรงงาน").max(100),
  email: z.string().trim().email("กรุณากรอกอีเมลให้ถูกต้อง"),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  password: z.string().min(6, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร").max(100),
});

export const updateFactoryStaffSchema = z.object({
  name: z.string().trim().min(2, "กรุณาระบุชื่อผู้ใช้งานโรงงาน").max(100).optional(),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  isActive: z.boolean().optional(),
  password: z
    .string()
    .min(6, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร")
    .max(100)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : undefined)),
});

export const factoryUpdatePoSchema = z.object({
  factoryStatus: z.enum(FACTORY_PO_STATUSES).optional(),
  factoryPromisedDate: z.string().datetime().optional().nullable(),
  supplierShippingBaht: z.number().min(0).max(500_000).optional(),
  supplierReceiptNo: z.string().trim().max(80).optional(),
  note: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        unitCostBaht: z.number().min(0).max(500_000),
        orderedQty: z.number().int().min(1).max(99_999).optional(),
      })
    )
    .optional(),
});

export type CreateDcInput = z.infer<typeof createDcSchema>;
export type UpdateDcInput = z.infer<typeof updateDcSchema>;
export type AdjustDcStockInput = z.infer<typeof adjustDcStockSchema>;
export type CreateFactoryInput = z.infer<typeof createFactorySchema>;
export type UpdateFactoryInput = z.infer<typeof updateFactorySchema>;
export type CreateFactoryStaffInput = z.infer<typeof createFactoryStaffSchema>;
export type UpdateFactoryStaffInput = z.infer<typeof updateFactoryStaffSchema>;
export type FactoryUpdatePoInput = z.infer<typeof factoryUpdatePoSchema>;
