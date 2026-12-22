import { z } from "zod";

export const CLEAR_ORDERS_CONFIRM_PHRASE = "CLEAR-ALL-ORDERS";

export const clearOrdersRequestSchema = z.object({
  confirmPhrase: z
    .string()
    .trim()
    .refine((val) => val === CLEAR_ORDERS_CONFIRM_PHRASE, {
      message: `กรุณาพิมพ์คำยืนยัน "${CLEAR_ORDERS_CONFIRM_PHRASE}" ให้ถูกต้อง`,
    }),
});

export type ClearOrdersRequest = z.infer<typeof clearOrdersRequestSchema>;
