import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import {
  jessyAudioTranscriptSchema,
  type JessyAudioTranscript,
} from "@/schemas/jessy-order.schema";
import {
  recordServerAiUsage,
  type ServerAiUsageContext,
} from "../ai-usage-recorder.service";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

export function normalizeLineAudioMimeType(rawContentType: string): string {
  const clean = rawContentType.split(";")[0]?.trim().toLowerCase() || "";
  if (clean === "audio/m4a" || clean === "audio/x-m4a" || clean === "video/mp4") {
    return "audio/mp4";
  }
  if (clean.startsWith("audio/")) {
    return clean;
  }
  return "audio/mp4";
}

function stripJsonFence(raw: string): string {
  return raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
}

export async function transcribeThaiAudioWithGemini(params: {
  buffer: Buffer;
  mimeType: string;
  catalogHints?: string[];
  fetchFn?: typeof fetch;
  apiKey?: string;
  model?: string;
  usageCtx?: ServerAiUsageContext;
}): Promise<JessyAudioTranscript | null> {
  const apiKey = (params.apiKey ?? process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey || params.buffer.length === 0 || params.buffer.length > MAX_AUDIO_BYTES) {
    return null;
  }

  const model = (params.model ?? process.env.GEMINI_MODEL ?? "").trim() || "gemini-flash-latest";
  const mimeType = normalizeLineAudioMimeType(params.mimeType);
  const hints = (params.catalogHints ?? []).slice(0, 40).join(", ");
  const prompt = `ถอดเสียงภาษาไทยจากคลิปเสียงลูกค้าที่กำลังสั่งอาหารร้าน SteakBoss (สเต๊กแช่แข็ง)
คำศัพท์สินค้าที่อาจพบ: ${hints || "พอร์คชอป, สเต๊กหมูพริกไทยดำ, สเต๊กไก่สไปซี่, ปลาซาบะ, ซอง, แพ็ค, ส่งรถเย็น, รับเอง"}
ตอบกลับเป็น JSON ล้วนเท่านั้น (ห้ามมี markdown):
{"transcript":"ข้อความที่ลูกค้าพูดทั้งหมดตามจริง","confidence":"high"|"medium"|"low","inaudible":boolean}
หากมีแต่เสียงรบกวนหรือฟังไม่ได้ยินคำพูดเลย ให้ตั้ง inaudible เป็น true และ transcript เป็น ""`;

  const fetchImpl = params.fetchFn ?? fetch;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const startedMs = Date.now();

  try {
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: params.buffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 400,
          responseMimeType: "application/json",
        },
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
        feature: "LINE_AUDIO_STT",
        channel: params.usageCtx?.channel ?? "LINE",
        model,
        counts,
        userId: params.usageCtx?.userId,
        threadId: params.usageCtx?.threadId,
        customerName: params.usageCtx?.customerName,
        latencyMs: Date.now() - startedMs,
      });
    }
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    if (!rawText.trim()) return null;

    const parsedJson = JSON.parse(stripJsonFence(rawText)) as unknown;
    const validated = jessyAudioTranscriptSchema.safeParse(parsedJson);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}
