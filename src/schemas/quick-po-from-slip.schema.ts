import { z } from "zod";
import { roundBaht } from "@/domain/money";
import { DEFAULT_QUICK_PO_SUPPLIER } from "@/domain/quick-po";
import { customerTypeSchema, quickPoItemInputSchema } from "./quick-po.schema";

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

export const createQuickPoFromSlipSchema = z
  .object({
    supplierName: z
      .string()
      .trim()
      .min(1, "กรุณาระบุชื่อบริษัทผู้ขาย")
      .max(120)
      .default(DEFAULT_QUICK_PO_SUPPLIER),
    expectedDate: expectedDateSchema,
    customerName: z.string().trim().min(1, "กรุณาระบุชื่อลูกค้า").max(120),
    customerPhone: z.string().trim().max(30).default(""),
    customerType: customerTypeSchema.default("INDIVIDUAL"),
    taxCompanyName: z.string().trim().max(160).default(""),
    taxId: z.string().trim().max(30).default(""),
    taxAddress: z.string().trim().max(400).default(""),
    note: z.string().trim().max(500).default(""),
    supplierSlipUrl: z.string().trim().max(300).optional().nullable(),
    supplierReceiptNo: z.string().trim().max(80).optional().default(""),
    supplierShippingBaht: moneyBahtSchema.default(0),
    supplierDiscountBaht: moneyBahtSchema.default(0),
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
  })
  .superRefine((data, ctx) => {
    if (data.customerType === "CORPORATE" && !data.taxCompanyName.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["taxCompanyName"],
        message: "ลูกค้านิติบุคคลกรุณาระบุชื่อบริษัทสำหรับออกใบกำกับภาษี",
      });
    }
  });

export type CreateQuickPoFromSlipInput = z.infer<typeof createQuickPoFromSlipSchema>;
