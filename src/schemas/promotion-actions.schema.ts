import { z } from "zod";

export function parseFlexiblePromoDate(
  val: unknown,
  isEndOfDay: boolean
): Date | null | "INVALID" {
  if (val === undefined || val === null || val === "") return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? "INVALID" : val;
  if (typeof val !== "string") return "INVALID";
  const trimmed = val.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}${isEndOfDay ? "T23:59:59.000Z" : "T00:00:00.000Z"}`
    : trimmed;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? "INVALID" : parsed;
}

export const applyBulkPromoPriceSchema = z
  .object({
    productIds: z
      .array(z.string().trim().min(1))
      .min(1, "กรุณาเลือกสินค้าอย่างน้อย 1 รายการ")
      .max(200),
    promotionPriceBaht: z.preprocess((val) => {
      if (val === "" || val === null || val === undefined) return null;
      return Number(val);
    }, z.number().min(0, "ราคาพิเศษต้องไม่ติดลบ").int("ราคาพิเศษต้องเป็นจำนวนเต็ม (ไม่มีทศนิยม)").nullable()),
    promotionStart: z.unknown().optional(),
    promotionEnd: z.unknown().optional(),
  })
  .superRefine((data, ctx) => {
    const start = parseFlexiblePromoDate(data.promotionStart, false);
    const end = parseFlexiblePromoDate(data.promotionEnd, true);
    if (start === "INVALID" || end === "INVALID") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["promotionStart"],
        message: "รูปแบบวันที่โปรโมชันไม่ถูกต้อง",
      });
    }
    if (start instanceof Date && end instanceof Date && end.getTime() < start.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["promotionEnd"],
        message: "วันสิ้นสุดโปรโมชันต้องไม่น้อยกว่าวันเริ่มต้น",
      });
    }
  })
  .transform((data) => {
    if (data.promotionPriceBaht === null) {
      return {
        productIds: [...new Set(data.productIds)],
        promotionPriceBaht: null as number | null,
        promotionStart: null as Date | null,
        promotionEnd: null as Date | null,
      };
    }
    return {
      productIds: [...new Set(data.productIds)],
      promotionPriceBaht: Math.round(data.promotionPriceBaht),
      promotionStart: parseFlexiblePromoDate(data.promotionStart, false) as Date | null,
      promotionEnd: parseFlexiblePromoDate(data.promotionEnd, true) as Date | null,
    };
  });

export const lineSendPromotionSchema = z
  .object({
    promotionIds: z
      .array(z.string().trim().min(1))
      .min(1, "กรุณาเลือกโปรโมชันอย่างน้อย 1 รายการ")
      .max(12),
    format: z.enum(["image_carousel", "flex_carousel"]).default("image_carousel"),
    mode: z.enum(["push", "broadcast"]).default("push"),
    testLineUserId: z.string().trim().max(120).optional(),
    altText: z.string().trim().max(400).optional(),
    publicBaseUrl: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "push" && !data.testLineUserId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["testLineUserId"],
        message: "กรุณาระบุ LINE User ID สำหรับการส่งทดสอบ",
      });
    }
  });
