import { z } from "zod";

export const aiUsageCategorySchema = z.enum([
  "LIVE_VOICE",
  "CHAT",
  "SLIP_VERIFY",
  "RECEIPT_OCR",
]);

export const aiUsageChannelSchema = z.enum(["WEB", "LINE", "ADMIN"]);

export const aiUsagePresetSchema = z.enum(["today", "7d", "30d", "custom"]);

const MAX_TOKENS_PER_EVENT = 2_000_000;

export const liveVoiceUsageEventItemSchema = z.object({
  clientEventKey: z.string().trim().min(1).max(80),
  promptTokens: z.number().int().min(0).max(MAX_TOKENS_PER_EVENT),
  outputTokens: z.number().int().min(0).max(MAX_TOKENS_PER_EVENT),
  cachedTokens: z.number().int().min(0).max(MAX_TOKENS_PER_EVENT).default(0),
  thinkingTokens: z.number().int().min(0).max(MAX_TOKENS_PER_EVENT).default(0),
  totalTokens: z.number().int().min(0).max(MAX_TOKENS_PER_EVENT * 2),
  model: z.string().trim().min(1).max(120).optional(),
  occurredAt: z.string().datetime().optional(),
});

export type LiveVoiceUsageEventItem = z.infer<typeof liveVoiceUsageEventItemSchema>;

export const liveVoiceUsageReportSchema = z.object({
  sessionId: z.string().trim().min(1).max(80),
  reportToken: z.string().trim().min(1).max(240),
  events: z.array(liveVoiceUsageEventItemSchema).max(50).default([]),
  durationSec: z.number().int().min(0).max(3600).default(0),
  isFinal: z.boolean().default(false),
});

export type LiveVoiceUsageReportInput = z.infer<typeof liveVoiceUsageReportSchema>;

const ymdDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const aiUsageReportQuerySchema = z.object({
  preset: aiUsagePresetSchema.default("7d"),
  from: ymdDateSchema.optional(),
  to: ymdDateSchema.optional(),
  category: aiUsageCategorySchema.optional(),
  channel: aiUsageChannelSchema.optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(5).max(100).default(20),
});

export type AiUsageReportQuery = z.infer<typeof aiUsageReportQuerySchema>;
