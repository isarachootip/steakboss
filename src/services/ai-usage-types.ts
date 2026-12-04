import type { AiTokenCounts, AiUsageCategory, AiUsageChannel, AiUsageFeature } from "@/domain/ai-token-pricing";

export interface AiUsageSessionRow {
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

export interface AiUsageEventRow {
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

export interface AiUsageSessionWhere {
  id?: string;
  threadId?: string;
  category?: string;
  channel?: string;
  lastEventAt?: { gte: Date };
  startedAt?: { gte: Date; lte: Date };
}

export interface AiUsageEventWhere {
  sessionId?: string;
  clientEventKey?: { in: string[] };
  createdAt?: { gte: Date; lte: Date };
  session?: { category?: string; channel?: string };
}

export interface AiUsageDbClient {
  aiUsageSession: {
    findFirst: (args: {
      where: AiUsageSessionWhere;
      orderBy: { lastEventAt: "desc" };
    }) => PromiseLike<AiUsageSessionRow | null>;
    findUnique: (args: { where: { id: string } }) => PromiseLike<AiUsageSessionRow | null>;
    findMany: (args: {
      where?: AiUsageSessionWhere;
      orderBy: { startedAt: "desc" };
      skip?: number;
      take?: number;
    }) => PromiseLike<AiUsageSessionRow[]>;
    count: (args: { where?: AiUsageSessionWhere }) => PromiseLike<number>;
    create: (args: {
      data: Partial<Omit<AiUsageSessionRow, "id">> & {
        category: string;
        channel: string;
        model: string;
      };
    }) => PromiseLike<AiUsageSessionRow>;
    update: (args: {
      where: { id: string };
      data: Partial<Omit<AiUsageSessionRow, "id">>;
    }) => PromiseLike<AiUsageSessionRow>;
  };
  aiUsageEvent: {
    findMany: (args: {
      where?: AiUsageEventWhere;
      orderBy?: { createdAt: "asc" };
    }) => PromiseLike<AiUsageEventRow[]>;
    create: (args: {
      data: Omit<AiUsageEventRow, "id" | "clientEventKey" | "latencyMs" | "createdAt" | "status"> & {
        clientEventKey?: string | null;
        status?: string;
        latencyMs?: number | null;
        createdAt?: Date;
      };
    }) => PromiseLike<AiUsageEventRow>;
  };
}

export interface RecordServerAiUsageParams {
  category: AiUsageCategory;
  feature: AiUsageFeature;
  channel: AiUsageChannel;
  model: string;
  counts: AiTokenCounts;
  status?: "OK" | "FAILED";
  userId?: string | null;
  threadId?: string | null;
  customerName?: string | null;
  referenceLabel?: string | null;
  latencyMs?: number | null;
  now?: Date;
}

export interface ServerAiUsageContext {
  userId?: string | null;
  threadId?: string | null;
  channel?: AiUsageChannel;
  customerName?: string | null;
  referenceLabel?: string | null;
}

export function roundUsd(v: number): number {
  return Math.round(v * 1_000_000) / 1_000_000;
}

export function roundThb(v: number): number {
  return Math.round(v * 10_000) / 10_000;
}
