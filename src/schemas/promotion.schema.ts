import { z } from "zod";
import type { ValidatedPromotionInput } from "@/domain/promotion-types";
import { parseFlexiblePromoDate } from "./promotion-actions.schema";

export {
  applyBulkPromoPriceSchema,
  lineSendPromotionSchema,
  parseFlexiblePromoDate,
} from "./promotion-actions.schema";

function normalizeNullableString(maxLen: number) {
  return z
    .preprocess((val) => {
      if (val === undefined || val === null) return null;
      if (typeof val === "string") {
        const trimmed = val.trim();
        return trimmed.length === 0 ? null : trimmed.slice(0, maxLen);
      }
      return val;
    }, z.string().max(maxLen).nullable())
    .optional()
    .default(null);
}

const isSafeUrl = (val: string): boolean => {
  const trimmed = val.trim();
  return (
    trimmed.startsWith("/") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://")
  );
};

export const promotionItemInputSchema = z.object({
  productId: z.string().trim().min(1, "กรุณาระบุรหัสสินค้า").max(100),
  promoPriceBaht: z.coerce
    .number()
    .refine((n) => Number.isFinite(n) && n >= 0, "ราคาพิเศษต้องเป็นตัวเลขที่ไม่ติดลบ")
    .refine((n) => Number.isInteger(n), "ราคาพิเศษต้องเป็นจำนวนเต็ม (ไม่มีทศนิยม)"),
  sortOrder: z.coerce.number().int().optional().default(0),
});

export const upsertPromotionSchema = z
  .object({
    title: z.string().trim().min(1, "กรุณาระบุชื่อแคมเปญ").max(160),
    subtitle: normalizeNullableString(200),
    badgeText: normalizeNullableString(40),
    bannerTitle: normalizeNullableString(160),
    description: normalizeNullableString(1000),
    footerText: normalizeNullableString(200),
    lineOrderUrl: normalizeNullableString(1000),
    imageUrl: z
      .string()
      .trim()
      .min(1, "กรุณาอัปโหลดหรือระบุรูปภาพแคมเปญ")
      .max(1000)
      .refine(isSafeUrl, "URL รูปภาพต้องขึ้นต้นด้วย /, http:// หรือ https://"),
    actionLabel: z
      .preprocess((val) => {
        if (typeof val !== "string") return "คลิก";
        const trimmed = val.trim();
        return trimmed ? trimmed.slice(0, 40) : "คลิก";
      }, z.string().min(1).max(40))
      .optional()
      .default("คลิก"),
    actionUrl: normalizeNullableString(1000),
    startDate: z.unknown().optional(),
    endDate: z.unknown().optional(),
    isActive: z.boolean().optional().default(true),
    sortOrder: z.coerce.number().int().optional().default(0),
    items: z.array(promotionItemInputSchema).optional().default([]),
  })
  .superRefine((data, ctx) => {
    const start = parseFlexiblePromoDate(data.startDate, false);
    const end = parseFlexiblePromoDate(data.endDate, true);
    if (start === "INVALID") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startDate"],
        message: "รูปแบบวันที่เริ่มต้นไม่ถูกต้อง",
      });
    }
    if (end === "INVALID") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "รูปแบบวันที่สิ้นสุดไม่ถูกต้อง",
      });
    }
    if (start instanceof Date && end instanceof Date && end.getTime() < start.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "วันสิ้นสุดต้องไม่น้อยกว่าวันเริ่มต้น",
      });
    }
  })
  .transform((data): ValidatedPromotionInput => {
    const startDate = parseFlexiblePromoDate(data.startDate, false) as Date | null;
    const endDate = parseFlexiblePromoDate(data.endDate, true) as Date | null;

    const seen = new Set<string>();
    const dedupedItems = [];
    for (let idx = 0; idx < data.items.length; idx += 1) {
      const item = data.items[idx]!;
      if (seen.has(item.productId)) continue;
      seen.add(item.productId);
      dedupedItems.push({
        productId: item.productId,
        promoPriceBaht: item.promoPriceBaht,
        sortOrder: Number.isFinite(item.sortOrder) ? item.sortOrder : idx,
      });
    }

    return {
      title: data.title,
      subtitle: data.subtitle,
      badgeText: data.badgeText,
      bannerTitle: data.bannerTitle,
      description: data.description,
      footerText: data.footerText,
      lineOrderUrl: data.lineOrderUrl,
      imageUrl: data.imageUrl,
      actionLabel: data.actionLabel,
      actionUrl: data.actionUrl,
      startDate,
      endDate,
      isActive: data.isActive,
      sortOrder: data.sortOrder,
      items: dedupedItems,
    };
  });
