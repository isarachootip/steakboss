import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import {
  buildJessyLiveToolDeclarations,
  buildJessyRealtimeInputConfig,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import {
  liveVoiceSessionResponseSchema,
  type LiveVoiceSessionResponse,
} from "@/schemas/live-voice.schema";
import {
  executeJessyLiveToolCall,
  type LiveCreatedOrder,
  type LiveQuoteSnapshot,
} from "./jessy-live-tools";

export async function fetchLiveVoiceSessionMeta(): Promise<LiveVoiceSessionResponse> {
  const channel =
    typeof window !== "undefined" && localStorage.getItem("sb_order_channel") === "LINE"
      ? "LINE"
      : "WEB";
  const res = await fetch("/api/voice/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ channel }),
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

export interface ConnectJessyLiveCallbacks {
  getOrderState: () => LiveVoiceOrderState;
  onSetupComplete: () => void;
  onSpeakingChange: (speaking: boolean) => void;
  onActivity: () => void;
  onTranscript: (speaker: "USER" | "JESSY" | "SYSTEM", text: string) => void;
  onTurnComplete: () => void;
  onStateChange: (next: LiveVoiceOrderState, quote: LiveQuoteSnapshot | null) => void;
  onOrderCreated: (order: LiveCreatedOrder) => void;
  onError: (message: string) => void;
  onClosed: (reasonMessage: string | null) => void;
}

export interface ConnectedJessyLiveHandle {
  session: Session;
  clearPendingCaptions: () => void;
}

export async function connectJessyLiveSession(params: {
  meta: LiveVoiceSessionResponse;
  audio: LivePcmAudioController;
  callbacks: ConnectJessyLiveCallbacks;
}): Promise<ConnectedJessyLiveHandle> {
  const { meta, audio, callbacks } = params;
  const ai = new GoogleGenAI({
    apiKey: meta.token,
    httpOptions: { apiVersion: meta.apiVersion },
  });

  const captionTimers = new Set<number>();
  const clearPendingCaptions = () => {
    for (const id of captionTimers) window.clearTimeout(id);
    captionTimers.clear();
  };
  const scheduleSynced = (delayMs: number, fn: () => void) => {
    if (delayMs <= 40) {
      fn();
      return;
    }
    const id = window.setTimeout(() => {
      captionTimers.delete(id);
      fn();
    }, delayMs);
    captionTimers.add(id);
  };

  let liveSession: Session | null = null;
  let greeted = false;

  liveSession = await ai.live.connect({
    model: meta.model,
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: meta.voiceName } },
      },
      systemInstruction: { parts: [{ text: meta.systemInstruction }] },
      tools: [{ functionDeclarations: buildJessyLiveToolDeclarations() }],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      realtimeInputConfig: buildJessyRealtimeInputConfig(),
      temperature: 0.4,
    },
    callbacks: {
      onmessage: (msg: LiveServerMessage) => {
        if (msg.setupComplete && !greeted) {
          greeted = true;
          callbacks.onSetupComplete();
          try {
            liveSession?.sendClientContent({
              turns: [
                {
                  role: "user",
                  parts: [{ text: "เริ่มทักทายลูกค้าสั้นๆ เป็นภาษาไทยตอนนี้เลยค่ะ" }],
                },
              ],
              turnComplete: true,
            });
          } catch { /* ignore if closing */ }
        }
        const sc = msg.serverContent;
        if (sc?.interrupted) {
          clearPendingCaptions();
          audio.interruptPlayback((playing) => callbacks.onSpeakingChange(playing));
          callbacks.onTurnComplete();
        }
        for (const part of sc?.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            callbacks.onActivity();
            audio.playPcm24kBase64(part.inlineData.data, (playing) => {
              callbacks.onSpeakingChange(playing);
            });
          }
        }
        if (sc?.inputTranscription?.text) {
          callbacks.onActivity();
          callbacks.onTranscript("USER", sc.inputTranscription.text);
        }
        if (sc?.outputTranscription?.text) {
          callbacks.onActivity();
          const chunk = sc.outputTranscription.text;
          const syncDelay = Math.max(0, audio.getQueuedPlaybackMs() - 260);
          scheduleSynced(syncDelay, () => callbacks.onTranscript("JESSY", chunk));
        }
        if (sc?.turnComplete) {
          const endDelay = Math.max(0, audio.getQueuedPlaybackMs() - 120);
          scheduleSynced(endDelay, () => callbacks.onTurnComplete());
        }
        if (msg.toolCall?.functionCalls?.length) {
          void Promise.all(
            msg.toolCall.functionCalls.map(async (call) => {
              const response = await executeJessyLiveToolCall({
                call,
                sessionMeta: meta,
                currentState: callbacks.getOrderState(),
                onStateChange: callbacks.onStateChange,
                onOrderCreated: callbacks.onOrderCreated,
              });
              return { id: call.id, name: call.name, response };
            })
          ).then((functionResponses) => {
            liveSession?.sendToolResponse({ functionResponses });
          });
        }
      },
      onerror: (ev: ErrorEvent) => {
        clearPendingCaptions();
        const detail = ev.message?.trim();
        callbacks.onError(
          detail
            ? `การเชื่อมต่อเสียงขัดข้อง: ${detail}`
            : "การเชื่อมต่อเสียงขัดข้อง กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ"
        );
      },
      onclose: (ev: CloseEvent) => {
        clearPendingCaptions();
        callbacks.onClosed(formatLiveCloseReason(ev));
      },
    },
  });

  return { session: liveSession, clearPendingCaptions };
}
