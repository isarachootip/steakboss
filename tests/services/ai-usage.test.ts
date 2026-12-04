import { describe, expect, it } from "vitest";
import {
  createLiveVoiceUsageSession,
  recordLiveVoiceUsageBatch,
  recordServerAiUsage,
  type AiUsageDbClient,
} from "@/services/ai-usage-recorder.service";
import {
  buildAiUsageReport,
  getAiUsageSessionEvents,
} from "@/services/ai-usage-report.service";

interface StoredSession {
  id: string;
  category: string;
  channel: string;
  model: string;
  userId: string | null;
  threadId: string | null;
  customerName: string;
  referenceLabel: string;
  status: string;
  startedAt: Date;
  lastEventAt: Date;
  endedAt: Date | null;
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

interface StoredEvent {
  id: string;
  sessionId: string;
  clientEventKey: string | null;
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
  createdAt: Date;
}

function createInMemoryAiUsageDb() {
  let seq = 0;
  const sessions: StoredSession[] = [];
  const events: StoredEvent[] = [];

  const db: AiUsageDbClient = {
    aiUsageSession: {
      findFirst: async (args) => {
        const w = args.where;
        const filtered = sessions.filter((s) => {
          if (w.threadId !== undefined && s.threadId !== w.threadId) return false;
          if (w.category !== undefined && s.category !== w.category) return false;
          if (w.lastEventAt?.gte && s.lastEventAt < w.lastEventAt.gte) return false;
          return true;
        });
        filtered.sort((a, b) => b.lastEventAt.getTime() - a.lastEventAt.getTime());
        return filtered[0] ?? null;
      },
      findUnique: async (args) => sessions.find((s) => s.id === args.where.id) ?? null,
      findMany: async (args) => {
        const w = args.where ?? {};
        let rows = sessions.filter((s) => {
          if (w.category && s.category !== w.category) return false;
          if (w.channel && s.channel !== w.channel) return false;
          if (w.startedAt?.gte && s.startedAt < w.startedAt.gte) return false;
          if (w.startedAt?.lte && s.startedAt > w.startedAt.lte) return false;
          return true;
        });
        rows = rows.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
        if (args.skip !== undefined) rows = rows.slice(args.skip);
        if (args.take !== undefined) rows = rows.slice(0, args.take);
        return rows;
      },
      count: async (args) => {
        const w = args.where ?? {};
        return sessions.filter((s) => {
          if (w.category && s.category !== w.category) return false;
          if (w.channel && s.channel !== w.channel) return false;
          if (w.startedAt?.gte && s.startedAt < w.startedAt.gte) return false;
          if (w.startedAt?.lte && s.startedAt > w.startedAt.lte) return false;
          return true;
        }).length;
      },
      create: async (args) => {
        const now = args.data.startedAt ?? new Date();
        const row: StoredSession = {
          id: `sess_${++seq}`,
          category: args.data.category,
          channel: args.data.channel,
          model: args.data.model,
          userId: args.data.userId ?? null,
          threadId: args.data.threadId ?? null,
          customerName: args.data.customerName ?? "ลูกค้าทั่วไป",
          referenceLabel: args.data.referenceLabel ?? "",
          status: args.data.status ?? "ACTIVE",
          startedAt: now,
          lastEventAt: args.data.lastEventAt ?? now,
          endedAt: args.data.endedAt ?? null,
          durationSec: args.data.durationSec ?? 0,
          turnCount: args.data.turnCount ?? 0,
          promptTokens: args.data.promptTokens ?? 0,
          outputTokens: args.data.outputTokens ?? 0,
          cachedTokens: args.data.cachedTokens ?? 0,
          thinkingTokens: args.data.thinkingTokens ?? 0,
          totalTokens: args.data.totalTokens ?? 0,
          costUsd: args.data.costUsd ?? 0,
          costThb: args.data.costThb ?? 0,
        };
        sessions.push(row);
        return row;
      },
      update: async (args) => {
        const row = sessions.find((s) => s.id === args.where.id);
        if (!row) throw new Error("not found");
        Object.assign(row, args.data);
        return row;
      },
    },
    aiUsageEvent: {
      findMany: async (args) => {
        const w = args.where ?? {};
        const filtered = events.filter((e) => {
          if (w.sessionId && e.sessionId !== w.sessionId) return false;
          if (w.clientEventKey?.in && (!e.clientEventKey || !w.clientEventKey.in.includes(e.clientEventKey))) {
            return false;
          }
          if (w.createdAt?.gte && e.createdAt < w.createdAt.gte) return false;
          if (w.createdAt?.lte && e.createdAt > w.createdAt.lte) return false;
          if (w.session) {
            const parent = sessions.find((s) => s.id === e.sessionId);
            if (!parent) return false;
            if (w.session.category && parent.category !== w.session.category) return false;
            if (w.session.channel && parent.channel !== w.session.channel) return false;
          }
          return true;
        });
        return filtered.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      },
      create: async (args) => {
        const row: StoredEvent = {
          id: `ev_${++seq}`,
          sessionId: args.data.sessionId,
          clientEventKey: args.data.clientEventKey ?? null,
          feature: args.data.feature,
          model: args.data.model,
          status: args.data.status ?? "OK",
          promptTokens: args.data.promptTokens,
          outputTokens: args.data.outputTokens,
          cachedTokens: args.data.cachedTokens,
          thinkingTokens: args.data.thinkingTokens,
          totalTokens: args.data.totalTokens,
          costUsd: args.data.costUsd,
          costThb: args.data.costThb,
          latencyMs: args.data.latencyMs ?? null,
          createdAt: args.data.createdAt ?? new Date(),
        };
        events.push(row);
        return row;
      },
    },
  };

  return { db, sessions, events };
}

describe("ai-usage recorder & report services", () => {
  it("groups chat events within 30-minute idle window and starts a new session after 30 minutes", async () => {
    const { db, sessions, events } = createInMemoryAiUsageDb();
    const t0 = new Date("2026-12-05T02:00:00.000Z"); // 09:00 BKK
    const t1 = new Date("2026-12-05T02:10:00.000Z"); // +10 min -> same session
    const t2 = new Date("2026-12-05T03:00:00.000Z"); // +50 min after t1 -> new session

    await recordServerAiUsage(
      {
        category: "CHAT",
        feature: "LINE_AUDIO_STT",
        channel: "LINE",
        model: "gemini-flash-latest",
        threadId: "thread_1",
        customerName: "คุณสมชาย",
        counts: { promptTokens: 500, outputTokens: 100, cachedTokens: 0, thinkingTokens: 0, totalTokens: 600 },
        now: t0,
      },
      db
    );
    await recordServerAiUsage(
      {
        category: "CHAT",
        feature: "CHAT_JESSY_ORDER",
        channel: "LINE",
        model: "gemini-flash-latest",
        threadId: "thread_1",
        customerName: "คุณสมชาย",
        counts: { promptTokens: 1000, outputTokens: 200, cachedTokens: 100, thinkingTokens: 50, totalTokens: 1250 },
        now: t1,
      },
      db
    );
    await recordServerAiUsage(
      {
        category: "CHAT",
        feature: "CHAT_BOSSBOT",
        channel: "LINE",
        model: "gemini-flash-latest",
        threadId: "thread_1",
        customerName: "คุณสมชาย",
        counts: { promptTokens: 400, outputTokens: 80, cachedTokens: 0, thinkingTokens: 0, totalTokens: 480 },
        now: t2,
      },
      db
    );

    expect(sessions).toHaveLength(2);
    expect(sessions[0]!.turnCount).toBe(2);
    expect(sessions[0]!.totalTokens).toBe(1850);
    expect(sessions[0]!.durationSec).toBe(600);
    expect(sessions[1]!.turnCount).toBe(1);
    expect(sessions[1]!.totalTokens).toBe(480);
    expect(events).toHaveLength(3);
  });

  it("enforces HMAC validation and idempotent event deduplication for Live Voice batches", async () => {
    const { db, sessions, events } = createInMemoryAiUsageDb();
    const created = await createLiveVoiceUsageSession(
      {
        channel: "WEB",
        model: "gemini-2.5-flash-native-audio-preview-12-2025",
        customerName: "ลูกค้าหน้าร้าน",
      },
      db
    );

    const bad = await recordLiveVoiceUsageBatch(
      {
        sessionId: created.usageSessionId,
        reportToken: "tampered.token",
        durationSec: 20,
        isFinal: false,
        events: [
          {
            clientEventKey: "turn-1",
            promptTokens: 1000,
            outputTokens: 300,
            cachedTokens: 0,
            thinkingTokens: 0,
            totalTokens: 1300,
          },
        ],
      },
      db
    );
    expect(bad.ok).toBe(false);
    expect(events).toHaveLength(0);

    const first = await recordLiveVoiceUsageBatch(
      {
        sessionId: created.usageSessionId,
        reportToken: created.usageReportToken,
        durationSec: 35,
        isFinal: false,
        events: [
          {
            clientEventKey: "turn-1",
            promptTokens: 1000,
            outputTokens: 300,
            cachedTokens: 0,
            thinkingTokens: 0,
            totalTokens: 1300,
          },
        ],
      },
      db
    );
    expect(first).toEqual({ ok: true, recordedEvents: 1 });

    // Resend duplicate turn-1 + new turn-2 with final flag
    const second = await recordLiveVoiceUsageBatch(
      {
        sessionId: created.usageSessionId,
        reportToken: created.usageReportToken,
        durationSec: 70,
        isFinal: true,
        events: [
          {
            clientEventKey: "turn-1",
            promptTokens: 1000,
            outputTokens: 300,
            cachedTokens: 0,
            thinkingTokens: 0,
            totalTokens: 1300,
          },
          {
            clientEventKey: "turn-2",
            promptTokens: 1500,
            outputTokens: 500,
            cachedTokens: 200,
            thinkingTokens: 0,
            totalTokens: 2000,
          },
        ],
      },
      db
    );
    expect(second).toEqual({ ok: true, recordedEvents: 1 });
    expect(events).toHaveLength(2);
    expect(sessions[0]!.turnCount).toBe(2);
    expect(sessions[0]!.totalTokens).toBe(3300);
    expect(sessions[0]!.durationSec).toBe(70);
    expect(sessions[0]!.status).toBe("COMPLETED");
  });

  it("reuses Live Voice session seamlessly on verified auto-recovery resume", async () => {
    const { db, sessions } = createInMemoryAiUsageDb();
    const initial = await createLiveVoiceUsageSession(
      { channel: "LINE", model: "gemini-2.5-flash-native-audio-preview-12-2025", customerName: "คุณนัท" },
      db
    );
    const resumed = await createLiveVoiceUsageSession(
      {
        channel: "LINE",
        model: "gemini-2.5-flash-native-audio-preview-12-2025",
        customerName: "คุณนัท",
        resumeUsageSessionId: initial.usageSessionId,
        resumeUsageReportToken: initial.usageReportToken,
      },
      db
    );
    expect(resumed.usageSessionId).toBe(initial.usageSessionId);
    expect(sessions).toHaveLength(1);
  });

  it("fails open without throwing when DB write errors during server logging", async () => {
    const brokenDb = {
      aiUsageSession: {
        findFirst: async () => {
          throw new Error("DB connection lost");
        },
      },
    } as unknown as AiUsageDbClient;

    const result = await recordServerAiUsage(
      {
        category: "CHAT",
        feature: "CHAT_BOSSBOT",
        channel: "WEB",
        model: "gemini-flash-latest",
        threadId: "t_err",
        counts: { promptTokens: 100, outputTokens: 50, cachedTokens: 0, thinkingTokens: 0, totalTokens: 150 },
      },
      brokenDb
    );
    expect(result).toBeNull();
  });

  it("builds Bangkok daily usage report, category breakdown, and turn drill-down events", async () => {
    const { db } = createInMemoryAiUsageDb();
    // Day 1 BKK: 2026-12-04 (2026-12-04T10:00:00Z = 17:00 BKK)
    await recordServerAiUsage(
      {
        category: "CHAT",
        feature: "CHAT_BOSSBOT",
        channel: "WEB",
        model: "gemini-flash-latest",
        threadId: "t_day1",
        customerName: "ลูกค้าเว็บ",
        counts: { promptTokens: 1000, outputTokens: 200, cachedTokens: 0, thinkingTokens: 0, totalTokens: 1200 },
        now: new Date("2026-12-04T10:00:00.000Z"),
      },
      db
    );
    // Day 2 BKK: 2026-12-05 (2026-12-04T18:00:00Z = 01:00 BKK on Dec 5!)
    const receiptSessId = await recordServerAiUsage(
      {
        category: "RECEIPT_OCR",
        feature: "RECEIPT_OCR",
        channel: "ADMIN",
        model: "gemini-flash-latest",
        customerName: "โรงงานอ่างทอง",
        referenceLabel: "PO-261205-01",
        counts: { promptTokens: 2000, outputTokens: 500, cachedTokens: 0, thinkingTokens: 0, totalTokens: 2500 },
        now: new Date("2026-12-04T18:00:00.000Z"),
      },
      db
    );

    const report = await buildAiUsageReport(
      { preset: "custom", from: "2026-12-04", to: "2026-12-05", page: 1, limit: 20 },
      db
    );
    expect(report.summary.totalSessions).toBe(2);
    expect(report.summary.totalTurns).toBe(2);
    expect(report.summary.totalTokens).toBe(3700);
    expect(report.dailyUsage).toHaveLength(2);
    expect(report.dailyUsage[0]!.date).toBe("2026-12-04");
    expect(report.dailyUsage[0]!.totalTokens).toBe(1200);
    expect(report.dailyUsage[1]!.date).toBe("2026-12-05");
    expect(report.dailyUsage[1]!.totalTokens).toBe(2500);

    const ocrOnly = await buildAiUsageReport(
      { preset: "custom", from: "2026-12-04", to: "2026-12-05", category: "RECEIPT_OCR", page: 1, limit: 20 },
      db
    );
    expect(ocrOnly.summary.totalSessions).toBe(1);
    expect(ocrOnly.summary.totalTokens).toBe(2500);

    const drilldown = await getAiUsageSessionEvents(receiptSessId!, db);
    expect(drilldown).toHaveLength(1);
    expect(drilldown[0]!.feature).toBe("RECEIPT_OCR");
  });
});
