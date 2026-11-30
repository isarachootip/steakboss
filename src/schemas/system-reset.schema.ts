import { z } from "zod";

export const SYSTEM_RESET_CONFIRM_PHRASE = "RESET-GO-LIVE";

export const systemResetRequestSchema = z.object({
  confirmPhrase: z
    .string()
    .trim()
    .refine((val) => val === SYSTEM_RESET_CONFIRM_PHRASE, {
      message: `กรุณาพิมพ์คำยืนยัน "${SYSTEM_RESET_CONFIRM_PHRASE}" ให้ถูกต้อง`,
    }),
  includeChats: z.boolean().default(true),
});

export type SystemResetRequest = z.infer<typeof systemResetRequestSchema>;
