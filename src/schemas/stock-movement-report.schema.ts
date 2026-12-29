import { z } from "zod";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const optionalDateString = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .refine((v) => !v || ISO_DATE_RE.test(v), {
    message: "รูปแบบวันที่ต้องเป็น YYYY-MM-DD",
  });

export const stockMovementReportQuerySchema = z
  .object({
    range: z.enum(["7d", "30d", "90d", "all", "custom"]).optional().default("30d"),
    from: optionalDateString,
    to: optionalDateString,
    dcId: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    categoryId: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    search: z
      .string()
      .trim()
      .max(100)
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    onlyMoved: z
      .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
      .optional()
      .transform((v) => v === true || v === "true" || v === "1"),
  })
  .superRefine((data, ctx) => {
    if (data.from && data.to && data.from > data.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["to"],
        message: "วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น",
      });
    }
  });

export type StockMovementReportQuery = z.infer<typeof stockMovementReportQuerySchema>;
