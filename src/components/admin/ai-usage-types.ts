import type { AiUsageCategory, AiUsageChannel, AiUsageDatePreset } from "@/domain/ai-token-pricing";

export interface AiUsageDailyItem {
  date: string;
  sessions: number;
  turns: number;
  promptTokens: number;
  outputTokens: number;
  cachedTokens: number;
  thinkingTokens: number;
  totalTokens: number;
  costUsd: number;
  costThb: number;
}

export interface AiUsageCategoryItem {
  category: AiUsageCategory;
  sessions: number;
  turns: number;
  totalTokens: number;
  costUsd: number;
  costThb: number;
}

export interface AiUsageSessionItem {
  id: string;
  category: string;
  channel: string;
  model: string;
  customerName: string;
  referenceLabel: string;
  status: string;
  startedAt: string;
  lastEventAt: string;
  endedAt: string | null;
  durationSec: number;
  turnCount: number;
  promptTokens: number;
  outputTokens: number;
  cachedTokens: number;
  thinkingTokens: number;
  totalTokens: number;
  costUsd: number;
  costThb: number;
}

export interface AiUsageEventItem {
  id: string;
  sessionId: string;
  feature: string;
  model: string;
  status: string;
  promptTokens: number;
  outputTokens: number;
  cachedTokens: number;
  thinkingTokens: number;
  totalTokens: number;
  costUsd: number;
  costThb: number;
  latencyMs: number | null;
  createdAt: string;
}

export interface AiUsageReportPayload {
  range: { preset: AiUsageDatePreset; fromDate: string; toDate: string };
  summary: {
    totalSessions: number;
    totalTurns: number;
    promptTokens: number;
    outputTokens: number;
    cachedTokens: number;
    thinkingTokens: number;
    totalTokens: number;
    costUsd: number;
    costThb: number;
  };
  byCategory: AiUsageCategoryItem[];
  dailyUsage: AiUsageDailyItem[];
  sessions: AiUsageSessionItem[];
  pagination: { page: number; limit: number; totalCount: number; totalPages: number };
}

export const CATEGORY_LABELS: Record<string, string> = {
  LIVE_VOICE: "คุยเสียงสด (Live Voice)",
  CHAT: "แชทข้อความ / คลิปเสียง",
  SLIP_VERIFY: "ตรวจสลิปโอนเงิน",
  RECEIPT_OCR: "OCR บิลโรงงาน",
};

export const FEATURE_LABELS: Record<string, string> = {
  LIVE_VOICE: "Live Voice Turn",
  CHAT_JESSY_ORDER: "น้อง Jessy รับออเดอร์",
  CHAT_BOSSBOT: "BossBot ตอบคำถาม",
  LINE_AUDIO_STT: "ถอดเสียง LINE",
  SLIP_VERIFY: "ตรวจสลิป Vision",
  RECEIPT_OCR: "อ่านบิล PO",
};

export const CHANNEL_LABELS: Record<AiUsageChannel, string> = {
  WEB: "Web",
  LINE: "LINE",
  ADMIN: "Admin",
};

export function formatTokens(n: number): string {
  return Math.round(n).toLocaleString("th-TH");
}

export function formatCostThb(v: number): string {
  return `฿${v.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

export function formatCostUsd(v: number): string {
  return `$${v.toFixed(4)}`;
}

export function formatBangkokDateTime(iso: string): string {
  return new Date(iso).toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function formatBangkokTimeOnly(iso: string): string {
  return new Date(iso).toLocaleTimeString("th-TH", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function formatDurationSec(sec: number): string {
  if (sec <= 0) return "< 1 วิ";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m} น. ${s} วิ` : `${s} วิ`;
}
