import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import {
  recordServerAiUsage,
  type ServerAiUsageContext,
} from "../ai-usage-recorder.service";
import { postGeminiGenerateContent } from "./gemini-rest-fetch";

export async function generateBossBotAiReply(
  systemContext: string,
  userMessage: string,
  usageCtx?: ServerAiUsageContext
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const primaryModel = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
  const result = await postGeminiGenerateContent({
    apiKey,
    primaryModel,
    body: {
      systemInstruction: { parts: [{ text: systemContext }] },
      contents: [{ role: "user", parts: [{ text: userMessage }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 320 },
    },
  });
  if (!result) return null;

  const counts = extractGeminiUsageMetadata(result.json.usageMetadata);
  if (counts) {
    await recordServerAiUsage({
      category: "CHAT",
      feature: "CHAT_BOSSBOT",
      channel: usageCtx?.channel ?? "WEB",
      model: result.modelUsed,
      counts,
      userId: usageCtx?.userId,
      threadId: usageCtx?.threadId,
      customerName: usageCtx?.customerName,
      latencyMs: result.latencyMs,
    });
  }

  const text = result.json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return text || null;
}
