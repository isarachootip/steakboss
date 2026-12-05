import { describe, expect, it, vi } from "vitest";
import {
  isRetryableGeminiStatus,
  resolveGeminiFallbackModels,
  withTimeout,
} from "@/domain/gemini-resilience";
import { postGeminiGenerateContent } from "@/services/adapters/gemini-rest-fetch";

describe("gemini-resilience domain & REST fallback", () => {
  it("builds deduplicated fallback model chain", () => {
    expect(resolveGeminiFallbackModels("gemini-flash-latest", undefined)).toEqual([
      "gemini-flash-latest",
      "gemini-2.5-flash-lite",
    ]);
    expect(resolveGeminiFallbackModels("gemini-2.5-flash-lite", "gemini-2.5-flash-lite")).toEqual([
      "gemini-2.5-flash-lite",
    ]);
    expect(
      resolveGeminiFallbackModels("gemini-2.5-flash", "gemini-2.5-flash-lite, gemini-2.0-flash")
    ).toEqual(["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"]);
  });

  it("identifies retryable HTTP status codes", () => {
    expect(isRetryableGeminiStatus(429)).toBe(true);
    expect(isRetryableGeminiStatus(503)).toBe(true);
    expect(isRetryableGeminiStatus(400)).toBe(false);
    expect(isRetryableGeminiStatus(401)).toBe(false);
  });

  it("rejects with timeout error when promise exceeds deadline", async () => {
    const slow = new Promise<string>((resolve) => setTimeout(() => resolve("late"), 200));
    await expect(withTimeout(slow, 15, "test-op")).rejects.toThrow("test-op timed out");
  });

  it("falls back to secondary model automatically when primary returns 429", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "สวัสดีครับ" }] } }],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
        }),
      });

    const result = await postGeminiGenerateContent({
      apiKey: "test-key",
      primaryModel: "gemini-flash-latest",
      fallbackModelsEnv: "gemini-2.5-flash-lite",
      body: { contents: [{ role: "user", parts: [{ text: "hi" }] }] },
      fetchFn: mockFetch as unknown as typeof fetch,
      timeoutMs: 1000,
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(result).not.toBeNull();
    expect(result?.modelUsed).toBe("gemini-2.5-flash-lite");
    expect(result?.json.candidates?.[0]?.content?.parts?.[0]?.text).toBe("สวัสดีครับ");
  });

  it("does not retry on 400 bad request", async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 400 });
    const result = await postGeminiGenerateContent({
      apiKey: "test-key",
      primaryModel: "gemini-flash-latest",
      fallbackModelsEnv: "gemini-2.5-flash-lite",
      body: {},
      fetchFn: mockFetch as unknown as typeof fetch,
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(result).toBeNull();
  });
});
