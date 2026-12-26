import { z } from "zod";
import { liveVoiceKmItemSchema } from "./voice-km.schema";

export const liveVoiceItemOpSchema = z.object({
  action: z.enum(["ADD", "SET", "REMOVE"]),
  productId: z.string().min(1),
  quantity: z.number().int().min(0).max(500).default(1),
});
export type LiveVoiceItemOp = z.infer<typeof liveVoiceItemOpSchema>;

export const liveUpdateCartArgsSchema = z.object({
  itemOps: z.array(liveVoiceItemOpSchema).min(1),
});
export type LiveUpdateCartArgs = z.infer<typeof liveUpdateCartArgsSchema>;

export const liveDeliveryArgsSchema = z.object({
  deliveryMethod: z.enum(["COLD_CHAIN", "FACTORY_PICKUP"]).optional(),
  useSavedAddress: z.boolean().optional(),
  customerName: z.string().trim().max(120).optional(),
  customerPhone: z.string().trim().max(30).optional(),
  addressText: z.string().trim().max(400).optional(),
  postalCode: z.string().trim().max(10).optional(),
  couponCode: z.string().trim().max(40).optional(),
  note: z.string().trim().max(300).optional(),
});
export type LiveDeliveryArgs = z.infer<typeof liveDeliveryArgsSchema>;

export const liveSearchCatalogArgsSchema = z.object({
  query: z.string().trim().min(1).max(120),
  category: z.string().trim().max(60).optional(),
});
export type LiveSearchCatalogArgs = z.infer<typeof liveSearchCatalogArgsSchema>;

export const liveSubmitOrderArgsSchema = z.object({
  confirmedByCustomer: z.boolean().default(true),
});
export type LiveSubmitOrderArgs = z.infer<typeof liveSubmitOrderArgsSchema>;

export const liveCatalogItemSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  categoryName: z.string(),
  priceBaht: z.number(),
  wholesalePriceBaht: z.number(),
  bulkPriceBaht: z.number().nullable().optional(),
  bulkMinQty: z.number().int().optional(),
  activePromoPriceBaht: z.number().nullable().optional(),
  packSize: z.number().int().optional(),
  weightGrams: z.number(),
  availableStock: z.number().int().min(0).optional(),
  tag: z.string().optional(),
  isBundle: z.boolean().optional(),
  platedImgUrl: z.string(),
  voiceName: z.string().optional(),
  voiceAliases: z.array(z.string()).optional(),
  voiceNote: z.string().optional(),
  voicePinned: z.boolean().optional(),
  promoCampaignTitles: z.array(z.string()).optional(),
});
export type LiveCatalogItem = z.infer<typeof liveCatalogItemSchema>;

export const livePromotionItemSummarySchema = z.object({
  productId: z.string(),
  productName: z.string(),
  regularPriceBaht: z.number(),
  promoPriceBaht: z.number(),
});
export type LivePromotionItemSummary = z.infer<typeof livePromotionItemSummarySchema>;

export const livePromotionSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  badgeText: z.string().nullable().optional(),
  subtitle: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  dateRangeText: z.string().nullable().optional(),
  items: z.array(livePromotionItemSummarySchema),
});
export type LivePromotionSummary = z.infer<typeof livePromotionSummarySchema>;

export const liveSavedAddressSchema = z.object({
  recipientName: z.string(),
  phone: z.string(),
  addressLine: z.string(),
  postalCode: z.string(),
});
export type LiveSavedAddress = z.infer<typeof liveSavedAddressSchema>;

export const liveTalkModeSchema = z.enum(["PTT", "AUTO"]);
export type LiveTalkMode = z.infer<typeof liveTalkModeSchema>;

export const liveVoiceSessionResponseSchema = z.object({
  token: z.string().min(1),
  model: z.string().min(1),
  voiceName: z.string().min(1),
  apiVersion: z.enum(["v1alpha", "v1beta"]),
  talkMode: liveTalkModeSchema.default("PTT"),
  maxDurationSec: z.number().int().positive(),
  silenceTimeoutSec: z.number().int().positive(),
  channel: z.enum(["LINE", "WEB"]),
  customerName: z.string().nullable(),
  customerPhone: z.string().nullable(),
  savedAddress: liveSavedAddressSchema.nullable(),
  wholesaleMinPacks: z.number().int().positive(),
  bkkShipBaht: z.number(),
  upcShipBaht: z.number(),
  freeShipThreshold: z.number(),
  catalog: z.array(liveCatalogItemSchema),
  fallbackCatalog: z.array(liveCatalogItemSchema).optional(),
  activePromotions: z.array(livePromotionSummarySchema).optional(),
  kmEntries: z.array(liveVoiceKmItemSchema).optional(),
  systemInstruction: z.string().min(1),
  usageSessionId: z.string().min(1).optional(),
  usageReportToken: z.string().min(1).optional(),
});
export type LiveVoiceSessionResponse = z.infer<typeof liveVoiceSessionResponseSchema>;

export const liveVoiceSessionRequestSchema = z.object({
  channel: z.enum(["LINE", "WEB"]).default("WEB"),
  talkMode: liveTalkModeSchema.default("PTT"),
  resumeUsageSessionId: z.string().trim().min(1).max(80).optional(),
  resumeUsageReportToken: z.string().trim().min(1).max(240).optional(),
  resumeContext: z.string().trim().min(1).max(4000).optional(),
  sessionResumptionHandle: z.string().trim().min(1).max(512).optional(),
});
