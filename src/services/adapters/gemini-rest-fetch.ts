import {
  GEMINI_REST_TIMEOUT_MS,
  isRetryableGeminiStatus,
  resolveGeminiFallbackModels,
} from "@/domain/gemini-resilience";

export interface GeminiGenerateContentJson {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  usageMetadata?: unknown;
}

export interface GeminiRestFetchResult {
  json: GeminiGenerateContentJson;
  modelUsed: string;
  latencyMs: number;
}

export async function postGeminiGenerateContent(params: {
  apiKey: string;
  primaryModel: string;
  body: Record<string, unknown>;
  fallbackModelsEnv?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}): Promise<GeminiRestFetchResult | null> {
  const models = resolveGeminiFallbackModels(params.primaryModel, params.fallbackModelsEnv);
  const fetchImpl = params.fetchFn ?? fetch;
  const timeoutMs = params.timeoutMs ?? GEMINI_REST_TIMEOUT_MS;
  const serializedBody = JSON.stringify(params.body);

  for (let i = 0; i < models.length; i += 1) {
    const model = models[i]!;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
    const startedMs = Date.now();
    const hasFallback = i < models.length - 1;

    try {
      const signal =
        typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(timeoutMs)
          : undefined;

      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: serializedBody,
        ...(signal ? { signal } : {}),
      });

      if (res.ok) {
        const json = (await res.json()) as GeminiGenerateContentJson;
        return { json, modelUsed: model, latencyMs: Date.now() - startedMs };
      }

      if (hasFallback && isRetryableGeminiStatus(res.status)) {
        console.warn(
          `[GEMINI_RESILIENCE] ${model} returned HTTP ${res.status}; falling back to ${models[i + 1]}`
        );
        continue;
      }

      console.warn(`[GEMINI_RESILIENCE] ${model} failed with HTTP ${res.status}`);
      return null;
    } catch (err) {
      if (hasFallback) {
        console.warn(
          `[GEMINI_RESILIENCE] ${model} threw (${err instanceof Error ? err.message : "unknown"}); falling back to ${models[i + 1]}`
        );
        continue;
      }
      return null;
    }
  }

  return null;
}
