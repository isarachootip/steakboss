import { db } from "@/lib/db";
import {
  formatBangkokDateKey,
  resolveBangkokDateRange,
  type AiUsageCategory,
} from "@/domain/ai-token-pricing";
import type { AiUsageReportQuery } from "@/schemas/ai-usage.schema";
import { roundThb, roundUsd, type AiUsageDbClient } from "./ai-usage-types";

export interface AiUsageDailyPoint {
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

export interface AiUsageCategorySummary {
  category: AiUsageCategory;
  sessions: number;
  turns: number;
  totalTokens: number;
  costUsd: number;
  costThb: number;
}

const CATEGORIES: readonly AiUsageCategory[] = [
  "LIVE_VOICE",
  "CHAT",
  "SLIP_VERIFY",
  "RECEIPT_OCR",
];

function createEmptyDay(date: string): AiUsageDailyPoint {
  return {
    date,
    sessions: 0,
    turns: 0,
    promptTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    thinkingTokens: 0,
    totalTokens: 0,
    costUsd: 0,
    costThb: 0,
  };
}

export async function buildAiUsageReport(
  query: AiUsageReportQuery,
  client: AiUsageDbClient = db
) {
  const { start, end, fromDate, toDate } = resolveBangkokDateRange({
    preset: query.preset,
    from: query.from,
    to: query.to,
  });

  const sessionWhere = {
    startedAt: { gte: start, lte: end },
    ...(query.category ? { category: query.category } : {}),
    ...(query.channel ? { channel: query.channel } : {}),
  };

  const eventWhere = {
    createdAt: { gte: start, lte: end },
    ...(query.category || query.channel
      ? {
          session: {
            ...(query.category ? { category: query.category } : {}),
            ...(query.channel ? { channel: query.channel } : {}),
          },
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [totalSessionsCount, pagedSessions, allSessionsInRange, eventsInRange] = await Promise.all([
    client.aiUsageSession.count({ where: sessionWhere }),
    client.aiUsageSession.findMany({
      where: sessionWhere,
      orderBy: { startedAt: "desc" },
      skip,
      take: query.limit,
    }),
    client.aiUsageSession.findMany({ where: sessionWhere, orderBy: { startedAt: "desc" } }),
    client.aiUsageEvent.findMany({ where: eventWhere, orderBy: { createdAt: "asc" } }),
  ]);

  const dailyMap = new Map<string, AiUsageDailyPoint>();
  const getDay = (date: string) => {
    const found = dailyMap.get(date);
    if (found) return found;
    const created = createEmptyDay(date);
    dailyMap.set(date, created);
    return created;
  };

  const categoryMap = new Map<AiUsageCategory, AiUsageCategorySummary>(
    CATEGORIES.map((category) => [
      category,
      { category, sessions: 0, turns: 0, totalTokens: 0, costUsd: 0, costThb: 0 },
    ])
  );

  for (const s of allSessionsInRange) {
    getDay(formatBangkokDateKey(s.startedAt)).sessions += 1;
    const cat = categoryMap.get(s.category as AiUsageCategory);
    if (cat) {
      cat.sessions += 1;
      cat.turns += s.turnCount;
      cat.totalTokens += s.totalTokens;
      cat.costUsd = roundUsd(cat.costUsd + s.costUsd);
      cat.costThb = roundThb(cat.costThb + s.costThb);
    }
  }

  const summary = {
    totalSessions: totalSessionsCount,
    totalTurns: eventsInRange.length,
    promptTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    thinkingTokens: 0,
    totalTokens: 0,
    costUsd: 0,
    costThb: 0,
  };

  for (const ev of eventsInRange) {
    summary.promptTokens += ev.promptTokens;
    summary.outputTokens += ev.outputTokens;
    summary.cachedTokens += ev.cachedTokens;
    summary.thinkingTokens += ev.thinkingTokens;
    summary.totalTokens += ev.totalTokens;
    summary.costUsd += ev.costUsd;
    summary.costThb += ev.costThb;

    const day = getDay(formatBangkokDateKey(ev.createdAt));
    day.turns += 1;
    day.promptTokens += ev.promptTokens;
    day.outputTokens += ev.outputTokens;
    day.cachedTokens += ev.cachedTokens;
    day.thinkingTokens += ev.thinkingTokens;
    day.totalTokens += ev.totalTokens;
    day.costUsd = roundUsd(day.costUsd + ev.costUsd);
    day.costThb = roundThb(day.costThb + ev.costThb);
  }

  summary.costUsd = roundUsd(summary.costUsd);
  summary.costThb = roundThb(summary.costThb);

  return {
    range: { preset: query.preset, fromDate, toDate },
    summary,
    byCategory: Array.from(categoryMap.values()),
    dailyUsage: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    sessions: pagedSessions.map((s) => ({
      ...s,
      startedAt: s.startedAt.toISOString(),
      lastEventAt: s.lastEventAt.toISOString(),
      endedAt: s.endedAt ? s.endedAt.toISOString() : null,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      totalCount: totalSessionsCount,
      totalPages: Math.max(1, Math.ceil(totalSessionsCount / query.limit)),
    },
  };
}

export async function getAiUsageSessionEvents(sessionId: string, client: AiUsageDbClient = db) {
  const rows = await client.aiUsageEvent.findMany({
    where: { sessionId },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() }));
}
