export const GEMINI_REST_TIMEOUT_MS = 12_000;
export const LIVE_TOOL_TIMEOUT_MS = 10_000;
export const LIVE_RESPONSE_WATCHDOG_MS = 14_000;
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-2.5-flash-lite";

const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);

export function isRetryableGeminiStatus(status: number): boolean {
  return RETRYABLE_HTTP_STATUSES.has(status);
}

export function resolveGeminiFallbackModels(
  primaryModel: string,
  fallbackEnv: string | undefined = process.env.GEMINI_FALLBACK_MODEL
): string[] {
  const ordered: string[] = [];
  const pushUnique = (raw: string | undefined) => {
    const clean = raw?.trim();
    if (clean && !ordered.includes(clean)) ordered.push(clean);
  };

  pushUnique(primaryModel);
  const fallbackSource =
    fallbackEnv !== undefined ? fallbackEnv : DEFAULT_GEMINI_FALLBACK_MODEL;
  for (const part of fallbackSource.split(",")) {
    pushUnique(part);
  }
  return ordered;
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
