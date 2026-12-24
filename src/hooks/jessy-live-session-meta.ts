import { Modality, type LiveConnectConfig } from "@google/genai";
import {
  buildJessyContextWindowCompressionConfig,
  buildJessyLiveToolDeclarations,
  buildJessyRealtimeInputConfig,
  buildJessySessionResumptionConfig,
} from "@/domain/jessy-live-config";
import {
  liveVoiceSessionResponseSchema,
  type LiveTalkMode,
  type LiveVoiceSessionResponse,
} from "@/schemas/live-voice.schema";

const DEFAULT_GREETING_PROMPT = "เริ่มทักทายลูกค้าสั้นๆ เป็นภาษาไทยตอนนี้เลยค่ะ";
const PROMO_FIRST_GREETING_PROMPT =
  "เริ่มทักทายลูกค้าสั้นๆ เป็นภาษาไทย พร้อมแนะนำแคมเปญโปรโมชันปัจจุบันขึ้นก่อนเป็นลำดับแรกตอนนี้เลยค่ะ";

export function resolveLiveGreetingPrompt(
  meta: LiveVoiceSessionResponse,
  initialUserPrompt?: string
): string {
  if (initialUserPrompt) return initialUserPrompt;
  return (meta.activePromotions?.length ?? 0) > 0
    ? PROMO_FIRST_GREETING_PROMPT
    : DEFAULT_GREETING_PROMPT;
}

export function buildLiveConnectConfig(
  meta: LiveVoiceSessionResponse,
  sessionResumptionHandle?: string
): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: meta.voiceName } } },
    systemInstruction: { parts: [{ text: meta.systemInstruction }] },
    tools: [{ functionDeclarations: buildJessyLiveToolDeclarations() }],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    realtimeInputConfig: buildJessyRealtimeInputConfig(meta.talkMode),
    sessionResumption: buildJessySessionResumptionConfig(sessionResumptionHandle),
    contextWindowCompression: buildJessyContextWindowCompressionConfig(),
    temperature: 0.4,
  };
}

export interface FetchLiveVoiceSessionOptions {
  talkMode?: LiveTalkMode;
  resume?: {
    usageSessionId: string;
    usageReportToken: string;
  };
  resumeContext?: string;
  sessionResumptionHandle?: string;
}

export async function fetchLiveVoiceSessionMeta(
  options?: FetchLiveVoiceSessionOptions
): Promise<LiveVoiceSessionResponse> {
  const channel =
    typeof window !== "undefined" && localStorage.getItem("sb_order_channel") === "LINE"
      ? "LINE"
      : "WEB";
  const resumeContext = options?.resumeContext?.trim().slice(0, 4000);
  const resumptionHandle = options?.sessionResumptionHandle?.trim();
  const res = await fetch("/api/voice/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      channel,
      talkMode: options?.talkMode ?? "PTT",
      ...(options?.resume
        ? {
            resumeUsageSessionId: options.resume.usageSessionId,
            resumeUsageReportToken: options.resume.usageReportToken,
          }
        : {}),
      ...(resumeContext ? { resumeContext } : {}),
      ...(resumptionHandle ? { sessionResumptionHandle: resumptionHandle } : {}),
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error((json as { error?: string }).error || "เปิดสายคุยไม่สำเร็จ");
  }
  return liveVoiceSessionResponseSchema.parse(json);
}

export function formatLiveCloseReason(ev: CloseEvent): string | null {
  if (ev.code === 1000 || ev.code === 1001) return null;
  const reason = (ev.reason || "").trim();
  if (/quota|exhausted|429|limit|billing/i.test(reason)) {
    return "โควต้า Gemini API เต็มชั่วคราว (Quota Exceeded) กรุณารอสักครู่หรือตรวจสอบ Billing/Quota ใน Google AI Studio ค่ะ";
  }
  if (/api key|auth|token|permission|403|401/i.test(reason)) {
    return `สิทธิ์การเชื่อมต่อ Gemini ไม่ผ่าน (${reason || ev.code}) กรุณาตรวจสอบ GEMINI_API_KEY บนเซิร์ฟเวอร์ค่ะ`;
  }
  if (reason) {
    return `สายถูกตัดจากระบบ AI (รหัส ${ev.code}): ${reason}`;
  }
  return `สายถูกตัดการเชื่อมต่อ (รหัส ${ev.code}) กรุณาลองกดเริ่มคุยใหม่อีกครั้งค่ะ`;
}
