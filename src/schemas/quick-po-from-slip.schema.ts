import { z } from "zod";
import { roundBaht } from "@/domain/money";
import { DEFAULT_QUICK_PO_SUPPLIER } from "@/domain/quick-po";
import { quickPoItemInputSchema } from "./quick-po.schema";

const moneyBahtSchema = z
  .number()
  .min(0, "จำนวนเงินต้องไม่ติดลบ")
  .max(10_000_000)
  .transform((n) => roundBaht(n));

const expectedDateSchema = z
  .string()
  .trim()
  .min(1, "กรุณาระบุกำหนดส่ง")
  .refine((val) => !Number.isNaN(Date.parse(val)), "รูปแบบวันที่กำหนดส่งไม่ถูกต้อง")
  .transform((val) => new Date(val));

export const createQuickPoFromSlipSchema = z.object({
  supplierName: z
    .string()
    .trim()
    .min(1, "กรุณาระบุชื่อบริษัทผู้ขาย")
    .max(120)
    .default(DEFAULT_QUICK_PO_SUPPLIER),
  expectedDate: expectedDateSchema,
  note: z.string().trim().max(500).default(""),
  supplierSlipUrl: z.string().trim().max(300).optional().nullable(),
  supplierReceiptNo: z.string().trim().max(80).optional().default(""),
  supplierShippingBaht: moneyBahtSchema.default(0),
  supplierDiscountBaht: moneyBahtSchema.default(0),
  receiveImmediately: z.boolean().default(false),
  items: z
    .array(quickPoItemInputSchema)
    .min(1, "กรุณานำเข้ารายการสินค้าอย่างน้อย 1 รายการ")
    .max(200)
    .refine((items) => {
      const productIds = items
        .map((i) => i.productId)
        .filter((id): id is string => Boolean(id));
      return new Set(productIds).size === productIds.length;
    }, "ห้ามเลือกสินค้า SKU ซ้ำกันในใบ PO เดียวกัน"),
});

export type CreateQuickPoFromSlipInput = z.infer<typeof createQuickPoFromSlipSchema>;
