import { z } from "zod";
import { DEFAULT_QUICK_PO_SUPPLIER } from "@/domain/quick-po";

const moneyBahtSchema = z
  .number()
  .min(0, "จำนวนเงินต้องไม่ติดลบ")
  .max(10_000_000)
  .transform((n) => Math.round(n * 100) / 100);

const expectedDateSchema = z
  .string()
  .trim()
  .min(1, "กรุณาระบุกำหนดส่ง")
  .refine((val) => !Number.isNaN(Date.parse(val)), "รูปแบบวันที่กำหนดส่งไม่ถูกต้อง")
  .transform((val) => new Date(val));

export const customerTypeSchema = z.enum(["INDIVIDUAL", "CORPORATE"]);

export const quickPoItemInputSchema = z
  .object({
    productId: z.string().trim().min(1).optional().nullable(),
    customName: z.string().trim().max(160).optional().default(""),
    unitLabel: z.string().trim().min(1).max(40).default("ชิ้น"),
    itemNote: z.string().trim().max(240).default(""),
    orderedQty: z.number().int().min(1, "จำนวนต้องอย่างน้อย 1").max(100_000),
    unitCostBaht: moneyBahtSchema.optional().default(0),
  })
  .refine(
    (item) => Boolean(item.productId) || item.customName.trim().length > 0,
    "กรุณาเลือกสินค้าหรือกรอกชื่อรายการอิสระ"
  );

export const createQuickPoSchema = z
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
    items: z
      .array(quickPoItemInputSchema)
      .min(1, "กรุณาเพิ่มรายการอย่างน้อย 1 รายการ")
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

export const supplierSubmitPricingSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        unitCostBaht: moneyBahtSchema,
        orderedQty: z.number().int().min(1).max(100_000).optional(),
      })
    )
    .min(1, "กรุณากรอกราคาอย่างน้อย 1 รายการ")
    .max(200),
  supplierShippingBaht: moneyBahtSchema.default(0),
  note: z.string().trim().max(500).optional(),
});

export const adminApprovePricingSchema = z
  .object({
    items: z
      .array(
        z.object({
          itemId: z.string().min(1),
          sellUnitPriceBaht: moneyBahtSchema,
        })
      )
      .min(1, "กรุณาระบุราคาขายอย่างน้อย 1 รายการ")
      .max(200),
    customerShippingBaht: moneyBahtSchema.default(0),
    customerDiscountBaht: moneyBahtSchema.default(0),
    customerType: customerTypeSchema.default("INDIVIDUAL"),
    taxCompanyName: z.string().trim().max(160).default(""),
    taxId: z.string().trim().max(30).default(""),
    taxAddress: z.string().trim().max(400).default(""),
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

export const customerSubmitPoSlipSchema = z.object({
  slipBase64: z.string().min(20, "กรุณาแนบรูปสลิปการโอนเงิน"),
  transRef: z.string().trim().max(100).optional(),
});

export const adminReviewPoSlipSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  rejectReason: z.string().trim().max(300).optional(),
});

export type CreateQuickPoInput = z.infer<typeof createQuickPoSchema>;
export type SupplierSubmitPricingInput = z.infer<typeof supplierSubmitPricingSchema>;
export type AdminApprovePricingInput = z.infer<typeof adminApprovePricingSchema>;
export type CustomerSubmitPoSlipInput = z.infer<typeof customerSubmitPoSlipSchema>;
export type AdminReviewPoSlipInput = z.infer<typeof adminReviewPoSlipSchema>;
