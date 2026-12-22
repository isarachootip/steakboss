import { z } from "zod";
import { roundBaht } from "@/domain/money";

const moneyBahtSchema = z
  .number()
  .min(0, "จำนวนเงินต้องไม่ติดลบ")
  .max(10_000_000)
  .transform((n) => roundBaht(n));

export const parseSupplierSlipSchema = z.object({
  imageBase64: z
    .string()
    .trim()
    .min(30, "กรุณาอัปโหลดรูปเอกสารสลิป Order")
    .max(22_000_000, "ไฟล์รูปภาพมีขนาดใหญ่เกินไป"),
});

export const geminiReceiptItemSchema = z.object({
  name: z.string().trim().min(1),
  qty: z.coerce.number().min(0.01).max(100_000).default(1),
  unitPriceBaht: z.coerce.number().min(0).max(10_000_000).optional(),
  lineTotalBaht: z.coerce.number().min(0).max(10_000_000).default(0),
});

export const geminiReceiptRawSchema = z.object({
  isReceipt: z.boolean().default(true),
  receiptNo: z.string().trim().max(80).optional().default(""),
  printedAt: z.string().trim().max(80).optional().default(""),
  customerName: z.string().trim().max(120).optional().default(""),
  customerPhone: z.string().trim().max(40).optional().default(""),
  subtotalBaht: z.coerce.number().min(0).max(10_000_000).optional().default(0),
  discountLabel: z.string().trim().max(120).optional().default(""),
  discountBaht: z.coerce.number().min(0).max(10_000_000).optional().default(0),
  grandTotalBaht: z.coerce.number().min(0).max(10_000_000).optional().default(0),
  totalQty: z.coerce.number().min(0).max(1_000_000).optional().default(0),
  items: z.array(geminiReceiptItemSchema).default([]),
});

export const importSupplierSlipSchema = z
  .object({
    supplierSlipUrl: z.string().trim().max(300).optional().nullable(),
    supplierReceiptNo: z.string().trim().max(80).optional().default(""),
    supplierShippingBaht: moneyBahtSchema.default(0),
    supplierDiscountBaht: moneyBahtSchema.default(0),
    note: z.string().trim().max(500).optional(),
    updatedItems: z
      .array(
        z.object({
          itemId: z.string().trim().min(1),
          orderedQty: z.number().int().min(1, "จำนวนต้องอย่างน้อย 1").max(100_000),
          unitCostBaht: moneyBahtSchema,
        })
      )
      .max(200)
      .default([]),
    addedItems: z
      .array(
        z.object({
          productName: z.string().trim().min(1, "กรุณาระบุชื่อรายการ").max(160),
          unitLabel: z.string().trim().min(1).max(40).default("ชิ้น"),
          itemNote: z.string().trim().max(240).optional().default(""),
          orderedQty: z.number().int().min(1, "จำนวนต้องอย่างน้อย 1").max(100_000),
          unitCostBaht: moneyBahtSchema,
        })
      )
      .max(200)
      .default([]),
  })
  .refine(
    (data) => data.updatedItems.length + data.addedItems.length > 0,
    "กรุณายืนยันราคาอย่างน้อย 1 รายการก่อนนำเข้า"
  )
  .refine((data) => {
    const ids = data.updatedItems.map((i) => i.itemId);
    return new Set(ids).size === ids.length;
  }, "พบรายการสินค้า PO ที่ถูกจับคู่ซ้ำกัน กรุณาตรวจสอบ");

export type ParseSupplierSlipInput = z.infer<typeof parseSupplierSlipSchema>;
export type ImportSupplierSlipInput = z.infer<typeof importSupplierSlipSchema>;
