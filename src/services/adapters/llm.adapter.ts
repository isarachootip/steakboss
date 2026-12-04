import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import {
  recordServerAiUsage,
  type ServerAiUsageContext,
} from "../ai-usage-recorder.service";

export async function generateBossBotAiReply(
  systemContext: string,
  userMessage: string,
  usageCtx?: ServerAiUsageContext
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const startedMs = Date.now();

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemContext }] },
        contents: [{ role: "user", parts: [{ text: userMessage }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 320 },
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: unknown;
    };
    const counts = extractGeminiUsageMetadata(json.usageMetadata);
    if (counts) {
      await recordServerAiUsage({
        category: "CHAT",
        feature: "CHAT_BOSSBOT",
        channel: usageCtx?.channel ?? "WEB",
        model,
        counts,
        userId: usageCtx?.userId,
        threadId: usageCtx?.threadId,
        customerName: usageCtx?.customerName,
        latencyMs: Date.now() - startedMs,
      });
    }
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  }
}
