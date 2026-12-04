import { db } from "@/lib/db";
import { calculateAiTokenCost, type AiTokenCounts } from "@/domain/ai-token-pricing";
import {
  createLiveUsageReportToken,
  verifyLiveUsageReportToken,
} from "@/lib/auth/ai-usage-token";
import type { LiveVoiceUsageReportInput } from "@/schemas/ai-usage.schema";
import { roundThb, roundUsd, type AiUsageDbClient } from "./ai-usage-types";

export async function createLiveVoiceUsageSession(
  params: {
    channel: "WEB" | "LINE";
    model: string;
    userId?: string | null;
    customerName?: string | null;
    resumeUsageSessionId?: string;
    resumeUsageReportToken?: string;
  },
  client: AiUsageDbClient = db
): Promise<{ usageSessionId: string; usageReportToken: string }> {
  if (
    params.resumeUsageSessionId &&
    params.resumeUsageReportToken &&
    verifyLiveUsageReportToken(params.resumeUsageReportToken, params.resumeUsageSessionId)
  ) {
    const existing = await client.aiUsageSession.findUnique({
      where: { id: params.resumeUsageSessionId },
    });
    if (existing && existing.category === "LIVE_VOICE") {
      return {
        usageSessionId: existing.id,
        usageReportToken: createLiveUsageReportToken(existing.id),
      };
    }
  }

  const now = new Date();
  const created = await client.aiUsageSession.create({
    data: {
      category: "LIVE_VOICE",
      channel: params.channel,
      model: params.model,
      userId: params.userId ?? null,
      customerName: params.customerName?.trim() || "ลูกค้าคุยเสียงสด",
      status: "ACTIVE",
      startedAt: now,
      lastEventAt: now,
    },
  });

  return {
    usageSessionId: created.id,
    usageReportToken: createLiveUsageReportToken(created.id),
  };
}

export async function recordLiveVoiceUsageBatch(
  input: LiveVoiceUsageReportInput,
  client: AiUsageDbClient = db
): Promise<
  { ok: true; recordedEvents: number } | { ok: false; reason: "INVALID_TOKEN" | "NOT_FOUND" }
> {
  if (!verifyLiveUsageReportToken(input.reportToken, input.sessionId)) {
    return { ok: false, reason: "INVALID_TOKEN" };
  }
  const session = await client.aiUsageSession.findUnique({ where: { id: input.sessionId } });
  if (!session || session.category !== "LIVE_VOICE") {
    return { ok: false, reason: "NOT_FOUND" };
  }

  const keys = input.events.map((e) => e.clientEventKey);
  const existingRows =
    keys.length > 0
      ? await client.aiUsageEvent.findMany({
          where: { sessionId: session.id, clientEventKey: { in: keys } },
        })
      : [];
  const seen = new Set(existingRows.map((r) => r.clientEventKey).filter(Boolean));
  const now = new Date();

  let addedTurns = 0;
  let addPrompt = 0;
  let addOutput = 0;
  let addCached = 0;
  let addThinking = 0;
  let addTotal = 0;
  let addUsd = 0;
  let addThb = 0;

  for (const ev of input.events) {
    if (seen.has(ev.clientEventKey)) continue;
    seen.add(ev.clientEventKey);
    const model = ev.model?.trim() || session.model;
    const counts: AiTokenCounts = {
      promptTokens: ev.promptTokens,
      outputTokens: ev.outputTokens,
      cachedTokens: Math.min(ev.promptTokens, ev.cachedTokens),
      thinkingTokens: ev.thinkingTokens,
      totalTokens:
        ev.totalTokens > 0
          ? ev.totalTokens
          : ev.promptTokens + ev.outputTokens + ev.thinkingTokens,
    };
    const cost = calculateAiTokenCost(model, counts);

    await client.aiUsageEvent.create({
      data: {
        sessionId: session.id,
        clientEventKey: ev.clientEventKey,
        feature: "LIVE_VOICE",
        model,
        status: "OK",
        ...counts,
        costUsd: cost.costUsd,
        costThb: cost.costThb,
        createdAt: ev.occurredAt ? new Date(ev.occurredAt) : now,
      },
    });
    addedTurns += 1;
    addPrompt += counts.promptTokens;
    addOutput += counts.outputTokens;
    addCached += counts.cachedTokens;
    addThinking += counts.thinkingTokens;
    addTotal += counts.totalTokens;
    addUsd += cost.costUsd;
    addThb += cost.costThb;
  }

  await client.aiUsageSession.update({
    where: { id: session.id },
    data: {
      lastEventAt: now,
      endedAt: input.isFinal ? now : session.endedAt,
      durationSec: Math.max(session.durationSec, input.durationSec),
      status: input.isFinal ? "COMPLETED" : session.status,
      turnCount: session.turnCount + addedTurns,
      promptTokens: session.promptTokens + addPrompt,
      outputTokens: session.outputTokens + addOutput,
      cachedTokens: session.cachedTokens + addCached,
      thinkingTokens: session.thinkingTokens + addThinking,
      totalTokens: session.totalTokens + addTotal,
      costUsd: roundUsd(session.costUsd + addUsd),
      costThb: roundThb(session.costThb + addThb),
    },
  });

  return { ok: true, recordedEvents: addedTurns };
}
