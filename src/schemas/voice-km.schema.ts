import { z } from "zod";

export const VOICE_KM_CATEGORIES = [
  "COOKING",
  "STORAGE",
  "DELIVERY",
  "PAYMENT",
  "PROMO",
  "GENERAL",
] as const;

export const voiceKmCategorySchema = z.enum(VOICE_KM_CATEGORIES);
export type VoiceKmCategory = z.infer<typeof voiceKmCategorySchema>;

export const VOICE_KM_CATEGORY_LABELS: Record<VoiceKmCategory, string> = {
  COOKING: "วิธีปรุง / หม้อทอด",
  STORAGE: "การเก็บรักษา",
  DELIVERY: "จัดส่งรถเย็น / รับเอง",
  PAYMENT: "การชำระเงิน",
  PROMO: "โปรโมชัน / ราคาส่ง",
  GENERAL: "ข้อมูลร้านทั่วไป",
};

export const upsertVoiceMenuMaskSchema = z.object({
  voiceName: z.string().trim().max(120).default(""),
  aliases: z.array(z.string().trim().min(1).max(60)).max(25).default([]),
  voiceNote: z.string().trim().max(180).default(""),
  isVisible: z.boolean().default(true),
  isPinned: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(9999).default(0),
});
export type UpsertVoiceMenuMaskInput = z.infer<typeof upsertVoiceMenuMaskSchema>;

export interface VoiceMenuMaskAdminRow {
  productId: string;
  sku: string;
  productName: string;
  categoryName: string;
  priceBaht: number;
  activePromoPriceBaht: number | null;
  isOnPromotion: boolean;
  promoCampaignTitles: string[];
  weightGrams: number;
  isActive: boolean;
  hasCustomMask: boolean;
  voiceName: string;
  aliases: string[];
  voiceNote: string;
  isVisible: boolean;
  isPinned: boolean;
  sortOrder: number;
  updatedAt: string | null;
}

export const upsertVoiceKmEntrySchema = z.object({
  category: voiceKmCategorySchema.default("GENERAL"),
  question: z.string().trim().min(2, "กรุณาระบุหัวข้อ/คำถาม").max(180),
  keywords: z.array(z.string().trim().min(1).max(60)).max(25).default([]),
  spokenAnswer: z.string().trim().min(2, "กรุณาระบุคำตอบสำหรับพูด").max(450),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(0),
});
export type UpsertVoiceKmEntryInput = z.infer<typeof upsertVoiceKmEntrySchema>;

export const patchVoiceKmEntrySchema = upsertVoiceKmEntrySchema.partial();
export type PatchVoiceKmEntryInput = z.infer<typeof patchVoiceKmEntrySchema>;

export interface VoiceKmEntryDto {
  id: string;
  category: VoiceKmCategory;
  question: string;
  keywords: string[];
  spokenAnswer: string;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
}

export const liveVoiceKmItemSchema = z.object({
  id: z.string(),
  category: voiceKmCategorySchema,
  question: z.string(),
  keywords: z.array(z.string()),
  spokenAnswer: z.string(),
  source: z.enum(["KM", "GUIDE", "PROMO"]).default("KM"),
});
export type LiveVoiceKmItem = z.infer<typeof liveVoiceKmItemSchema>;

export const liveSearchVoiceKmArgsSchema = z.object({
  query: z.string().trim().min(1).max(160),
  category: voiceKmCategorySchema.optional(),
});
export type LiveSearchVoiceKmArgs = z.infer<typeof liveSearchVoiceKmArgsSchema>;
