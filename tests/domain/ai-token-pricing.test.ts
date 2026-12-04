import { describe, expect, it } from "vitest";
import {
  calculateAiTokenCost,
  extractGeminiUsageMetadata,
  formatBangkokDateKey,
  resolveBangkokDateRange,
  resolveUsdToThbRate,
} from "@/domain/ai-token-pricing";

describe("ai-token-pricing domain", () => {
  it("extracts REST generateContent usageMetadata with candidatesTokenCount", () => {
    const counts = extractGeminiUsageMetadata({
      promptTokenCount: 1200,
      candidatesTokenCount: 350,
      cachedContentTokenCount: 200,
      thoughtsTokenCount: 50,
      totalTokenCount: 1600,
    });
    expect(counts).toEqual({
      promptTokens: 1200,
      outputTokens: 350,
      cachedTokens: 200,
      thinkingTokens: 50,
      totalTokens: 1600,
    });
  });

  it("extracts Live API usageMetadata with responseTokenCount and toolUsePromptTokenCount", () => {
    const counts = extractGeminiUsageMetadata({
      promptTokenCount: 800,
      toolUsePromptTokenCount: 150,
      responseTokenCount: 420,
      thoughtsTokenCount: 30,
    });
    expect(counts).toEqual({
      promptTokens: 950,
      outputTokens: 420,
      cachedTokens: 0,
      thinkingTokens: 30,
      totalTokens: 1400,
    });
  });

  it("returns null for missing or invalid usageMetadata", () => {
    expect(extractGeminiUsageMetadata(undefined)).toBeNull();
    expect(extractGeminiUsageMetadata(null)).toBeNull();
    expect(extractGeminiUsageMetadata({})).toBeNull();
  });

  it("calculates USD and THB cost accurately for flash text and native audio models", () => {
    const textCost = calculateAiTokenCost(
      "gemini-flash-latest",
      {
        promptTokens: 1_000_000,
        outputTokens: 1_000_000,
        cachedTokens: 0,
        thinkingTokens: 0,
        totalTokens: 2_000_000,
      },
      35
    );
    expect(textCost.costUsd).toBeCloseTo(2.8, 4);
    expect(textCost.costThb).toBeCloseTo(98, 2);

    const audioCost = calculateAiTokenCost(
      "gemini-2.5-flash-native-audio-preview-12-2025",
      {
        promptTokens: 1_000_000,
        outputTokens: 1_000_000,
        cachedTokens: 0,
        thinkingTokens: 0,
        totalTokens: 2_000_000,
      },
      35
    );
    expect(audioCost.costUsd).toBeGreaterThan(textCost.costUsd);
    expect(audioCost.costThb).toBeCloseTo(audioCost.costUsd * 35, 2);
  });

  it("discounts cached input tokens relative to uncached prompt tokens", () => {
    const uncached = calculateAiTokenCost(
      "gemini-2.5-flash",
      { promptTokens: 1_000_000, outputTokens: 0, cachedTokens: 0, thinkingTokens: 0, totalTokens: 1_000_000 },
      34.5
    );
    const cached = calculateAiTokenCost(
      "gemini-2.5-flash",
      { promptTokens: 1_000_000, outputTokens: 0, cachedTokens: 800_000, thinkingTokens: 0, totalTokens: 1_000_000 },
      34.5
    );
    expect(cached.costUsd).toBeLessThan(uncached.costUsd);
  });

  it("resolves USD/THB rate with safe fallback", () => {
    expect(resolveUsdToThbRate(undefined)).toBe(34.5);
    expect(resolveUsdToThbRate("36.2")).toBe(36.2);
    expect(resolveUsdToThbRate("-5")).toBe(34.5);
    expect(resolveUsdToThbRate("abc")).toBe(34.5);
  });

  it("formats dates and resolves ranges in Asia/Bangkok (UTC+7)", () => {
    // 2026-12-04T18:30:00Z == 2026-12-05T01:30:00+07:00
    const utcLateEvening = new Date("2026-12-04T18:30:00.000Z");
    expect(formatBangkokDateKey(utcLateEvening)).toBe("2026-12-05");

    const todayRange = resolveBangkokDateRange({
      preset: "today",
      now: utcLateEvening,
    });
    expect(todayRange.fromDate).toBe("2026-12-05");
    expect(todayRange.toDate).toBe("2026-12-05");
    expect(todayRange.start.toISOString()).toBe("2026-12-04T17:00:00.000Z");
    expect(todayRange.end.toISOString()).toBe("2026-12-05T16:59:59.999Z");

    const customRange = resolveBangkokDateRange({
      preset: "custom",
      from: "2026-12-01",
      to: "2026-12-05",
      now: utcLateEvening,
    });
    expect(customRange.fromDate).toBe("2026-12-01");
    expect(customRange.toDate).toBe("2026-12-05");
    expect(customRange.start.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(customRange.end.toISOString()).toBe("2026-12-05T16:59:59.999Z");
  });
});
