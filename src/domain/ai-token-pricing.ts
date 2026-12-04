export type AiUsageCategory = "LIVE_VOICE" | "CHAT" | "SLIP_VERIFY" | "RECEIPT_OCR";

export type AiUsageFeature =
  | "LIVE_VOICE"
  | "CHAT_JESSY_ORDER"
  | "CHAT_BOSSBOT"
  | "LINE_AUDIO_STT"
  | "SLIP_VERIFY"
  | "RECEIPT_OCR";

export type AiUsageChannel = "WEB" | "LINE" | "ADMIN";
export type AiUsageDatePreset = "today" | "7d" | "30d" | "custom";

export interface AiTokenCounts {
  promptTokens: number;
  outputTokens: number;
  cachedTokens: number;
  thinkingTokens: number;
  totalTokens: number;
}

export interface AiCostEstimate {
  costUsd: number;
  costThb: number;
}

interface ModelRatePerMillion {
  inputUsd: number;
  cachedInputUsd: number;
  outputUsd: number;
}

export const AI_CHAT_SESSION_IDLE_MS = 30 * 60 * 1000;
export const DEFAULT_USD_TO_THB_RATE = 34.5;
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

const FLASH_TEXT_RATE: ModelRatePerMillion = {
  inputUsd: 0.3,
  cachedInputUsd: 0.075,
  outputUsd: 2.5,
};

const NATIVE_AUDIO_RATE: ModelRatePerMillion = {
  inputUsd: 3.0,
  cachedInputUsd: 0.75,
  outputUsd: 12.0,
};

const PRO_TEXT_RATE: ModelRatePerMillion = {
  inputUsd: 1.25,
  cachedInputUsd: 0.31,
  outputUsd: 10.0,
};

function toNonNegInt(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}

export function extractGeminiUsageMetadata(raw: unknown): AiTokenCounts | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const basePrompt = toNonNegInt(obj.promptTokenCount);
  const toolUsePrompt = toNonNegInt(obj.toolUsePromptTokenCount);
  const promptTokens = basePrompt + toolUsePrompt;
  const outputTokens =
    toNonNegInt(obj.candidatesTokenCount) || toNonNegInt(obj.responseTokenCount);
  const cachedTokens = Math.min(promptTokens, toNonNegInt(obj.cachedContentTokenCount));
  const thinkingTokens = toNonNegInt(obj.thoughtsTokenCount);
  const reportedTotal = toNonNegInt(obj.totalTokenCount);
  const computedTotal = promptTokens + outputTokens + thinkingTokens;
  const totalTokens = reportedTotal > 0 ? reportedTotal : computedTotal;

  if (totalTokens === 0 && promptTokens === 0 && outputTokens === 0) {
    return null;
  }

  return { promptTokens, outputTokens, cachedTokens, thinkingTokens, totalTokens };
}

export function resolveUsdToThbRate(envValue?: string): number {
  const raw = envValue ?? process.env.AI_USD_TO_THB_RATE;
  if (!raw) return DEFAULT_USD_TO_THB_RATE;
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
    return DEFAULT_USD_TO_THB_RATE;
  }
  return parsed;
}

export function resolveModelPricing(model: string): ModelRatePerMillion {
  const m = model.toLowerCase();
  if (m.includes("native-audio") || m.includes("live")) return NATIVE_AUDIO_RATE;
  if (m.includes("pro")) return PRO_TEXT_RATE;
  return FLASH_TEXT_RATE;
}

export function calculateAiTokenCost(
  model: string,
  counts: AiTokenCounts,
  usdToThbRate: number = resolveUsdToThbRate()
): AiCostEstimate {
  const rate = resolveModelPricing(model);
  const cached = Math.min(counts.promptTokens, Math.max(0, counts.cachedTokens));
  const uncachedPrompt = Math.max(0, counts.promptTokens - cached);
  const billableOutput = Math.max(0, counts.outputTokens) + Math.max(0, counts.thinkingTokens);

  const rawUsd =
    (uncachedPrompt * rate.inputUsd +
      cached * rate.cachedInputUsd +
      billableOutput * rate.outputUsd) /
    1_000_000;

  const costUsd = Math.round(rawUsd * 1_000_000) / 1_000_000;
  const costThb = Math.round(costUsd * usdToThbRate * 10_000) / 10_000;
  return { costUsd, costThb };
}

export function formatBangkokDateKey(date: Date): string {
  const shifted = new Date(date.getTime() + BANGKOK_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function bangkokStartOfDay(ymd: string): Date {
  const p = parseYmd(ymd);
  if (!p) throw new Error(`Invalid date key: ${ymd}`);
  return new Date(Date.UTC(p.year, p.month - 1, p.day, 0, 0, 0, 0) - BANGKOK_OFFSET_MS);
}

function bangkokEndOfDay(ymd: string): Date {
  return new Date(bangkokStartOfDay(ymd).getTime() + DAY_MS - 1);
}

export function resolveBangkokDateRange(params: {
  preset?: AiUsageDatePreset;
  from?: string;
  to?: string;
  now?: Date;
}): { start: Date; end: Date; fromDate: string; toDate: string } {
  const now = params.now ?? new Date();
  const todayKey = formatBangkokDateKey(now);
  const preset = params.preset ?? "7d";

  if (preset === "custom" && params.from && params.to && parseYmd(params.from) && parseYmd(params.to)) {
    const [fromDate, toDate] = params.from <= params.to ? [params.from, params.to] : [params.to, params.from];
    return { start: bangkokStartOfDay(fromDate), end: bangkokEndOfDay(toDate), fromDate, toDate };
  }

  const spanDays = preset === "today" ? 1 : preset === "30d" ? 30 : 7;
  const end = bangkokEndOfDay(todayKey);
  const start = new Date(bangkokStartOfDay(todayKey).getTime() - (spanDays - 1) * DAY_MS);
  const fromDate = formatBangkokDateKey(start);
  return { start, end, fromDate, toDate: todayKey };
}
