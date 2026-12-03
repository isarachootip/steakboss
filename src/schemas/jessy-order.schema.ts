import { z } from "zod";

export const jessyDeliveryMethodSchema = z.enum(["COLD_CHAIN", "FACTORY_PICKUP"]);
export type JessyDeliveryMethod = z.infer<typeof jessyDeliveryMethodSchema>;

export const jessyDraftStageSchema = z.enum([
  "BROWSING",
  "COLLECTING_INFO",
  "AWAITING_CONFIRM",
]);
export type JessyDraftStage = z.infer<typeof jessyDraftStageSchema>;

export const jessyDraftItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(500),
});
export type JessyDraftItem = z.infer<typeof jessyDraftItemSchema>;

export const jessyOrderDraftSchema = z.object({
  stage: jessyDraftStageSchema.default("BROWSING"),
  items: z.array(jessyDraftItemSchema).default([]),
  deliveryMethod: jessyDeliveryMethodSchema.nullable().default(null),
  customerName: z.string().trim().max(120).nullable().default(null),
  customerPhone: z.string().trim().max(30).nullable().default(null),
  addressText: z.string().trim().max(400).nullable().default(null),
  postalCode: z.string().trim().max(10).nullable().default(null),
  couponCode: z.string().trim().max(40).default(""),
  note: z.string().trim().max(300).default(""),
  updatedAt: z.string().datetime(),
});
export type JessyOrderDraft = z.infer<typeof jessyOrderDraftSchema>;

export const jessyItemOpSchema = z.object({
  action: z.enum(["ADD", "SET", "REMOVE"]),
  productId: z.string().min(1),
  quantity: z.number().int().min(0).max(500).default(1),
});
export type JessyItemOp = z.infer<typeof jessyItemOpSchema>;

export const jessyIntentKindSchema = z.enum([
  "ORDER_UPDATE",
  "CONFIRM_ORDER",
  "CANCEL_DRAFT",
  "ASK_QUESTION",
  "HANDOFF",
  "NOT_ORDER",
]);
export type JessyIntentKind = z.infer<typeof jessyIntentKindSchema>;

export const jessyAiDecisionSchema = z.object({
  intent: jessyIntentKindSchema,
  itemOps: z.array(jessyItemOpSchema).default([]),
  deliveryMethod: jessyDeliveryMethodSchema.nullable().optional(),
  useSavedAddress: z.boolean().optional(),
  customerName: z.string().trim().max(120).nullable().optional(),
  customerPhone: z.string().trim().max(30).nullable().optional(),
  addressText: z.string().trim().max(400).nullable().optional(),
  postalCode: z.string().trim().max(10).nullable().optional(),
  couponCode: z.string().trim().max(40).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
  assistantMessage: z.string().trim().max(600).optional(),
});
export type JessyAiDecision = z.infer<typeof jessyAiDecisionSchema>;

export const jessyAudioTranscriptSchema = z.object({
  transcript: z.string().trim().max(1500),
  confidence: z.enum(["high", "medium", "low"]).default("medium"),
  inaudible: z.boolean().default(false),
});
export type JessyAudioTranscript = z.infer<typeof jessyAudioTranscriptSchema>;
