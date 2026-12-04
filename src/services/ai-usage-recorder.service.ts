import { db } from "@/lib/db";
import { AI_CHAT_SESSION_IDLE_MS, calculateAiTokenCost } from "@/domain/ai-token-pricing";
import {
  roundThb,
  roundUsd,
  type AiUsageDbClient,
  type AiUsageSessionRow,
  type RecordServerAiUsageParams,
} from "./ai-usage-types";

export { createLiveVoiceUsageSession, recordLiveVoiceUsageBatch } from "./ai-usage-live.service";
export type { AiUsageDbClient, RecordServerAiUsageParams, ServerAiUsageContext } from "./ai-usage-types";

export async function recordServerAiUsage(
  params: RecordServerAiUsageParams,
  client: AiUsageDbClient = db
): Promise<string | null> {
  try {
    const now = params.now ?? new Date();
    const cost = calculateAiTokenCost(params.model, params.counts);
    const status = params.status ?? "OK";

    let session: AiUsageSessionRow | null = null;
    if (params.category === "CHAT" && params.threadId) {
      const idleCutoff = new Date(now.getTime() - AI_CHAT_SESSION_IDLE_MS);
      session = await client.aiUsageSession.findFirst({
        where: { threadId: params.threadId, category: "CHAT", lastEventAt: { gte: idleCutoff } },
        orderBy: { lastEventAt: "desc" },
      });
    }

    if (!session) {
      session = await client.aiUsageSession.create({
        data: {
          category: params.category,
          channel: params.channel,
          model: params.model,
          userId: params.userId ?? null,
          threadId: params.threadId ?? null,
          customerName: params.customerName?.trim() || "ลูกค้าทั่วไป",
          referenceLabel: params.referenceLabel?.trim() || "",
          status: status === "FAILED" ? "FAILED" : "COMPLETED",
          startedAt: now,
          lastEventAt: now,
          endedAt: now,
          durationSec: 0,
          turnCount: 1,
          ...params.counts,
          costUsd: cost.costUsd,
          costThb: cost.costThb,
        },
      });
    } else {
      const durationSec = Math.max(
        session.durationSec,
        Math.round((now.getTime() - session.startedAt.getTime()) / 1000)
      );
      await client.aiUsageSession.update({
        where: { id: session.id },
        data: {
          model: params.model,
          lastEventAt: now,
          endedAt: now,
          durationSec,
          turnCount: session.turnCount + 1,
          promptTokens: session.promptTokens + params.counts.promptTokens,
          outputTokens: session.outputTokens + params.counts.outputTokens,
          cachedTokens: session.cachedTokens + params.counts.cachedTokens,
          thinkingTokens: session.thinkingTokens + params.counts.thinkingTokens,
          totalTokens: session.totalTokens + params.counts.totalTokens,
          costUsd: roundUsd(session.costUsd + cost.costUsd),
          costThb: roundThb(session.costThb + cost.costThb),
          status: "COMPLETED",
        },
      });
    }

    await client.aiUsageEvent.create({
      data: {
        sessionId: session.id,
        feature: params.feature,
        model: params.model,
        status,
        ...params.counts,
        costUsd: cost.costUsd,
        costThb: cost.costThb,
        latencyMs: params.latencyMs ?? null,
        createdAt: now,
      },
    });
    return session.id;
  } catch (err) {
    console.error("[AI_USAGE] recordServerAiUsage failed:", err);
    return null;
  }
}
