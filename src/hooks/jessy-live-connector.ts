import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import {
  buildJessyLiveToolDeclarations,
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

export interface ConnectJessyLiveCallbacks {
  getOrderState: () => LiveVoiceOrderState;
  onConnected: () => void;
  onSpeakingChange: (speaking: boolean) => void;
  onActivity: () => void;
  onTranscript: (speaker: "USER" | "JESSY" | "SYSTEM", text: string) => void;
  onStateChange: (next: LiveVoiceOrderState, quote: LiveQuoteSnapshot | null) => void;
  onOrderCreated: (order: LiveCreatedOrder) => void;
  onError: (message: string) => void;
  onClosed: () => void;
}

export async function connectJessyLiveSession(params: {
  meta: LiveVoiceSessionResponse;
  audio: LivePcmAudioController;
  callbacks: ConnectJessyLiveCallbacks;
}): Promise<Session> {
  const { meta, audio, callbacks } = params;
  const ai = new GoogleGenAI({
    apiKey: meta.token,
    httpOptions: { apiVersion: meta.apiVersion },
  });

  let liveSession: Session | null = null;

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
    },
    callbacks: {
      onopen: () => {
        callbacks.onConnected();
      },
      onmessage: (msg: LiveServerMessage) => {
        const sc = msg.serverContent;
        if (sc?.interrupted) {
          audio.interruptPlayback((playing) => callbacks.onSpeakingChange(playing));
        }
        if (sc?.inputTranscription?.text) {
          callbacks.onActivity();
          callbacks.onTranscript("USER", sc.inputTranscription.text);
        }
        if (sc?.outputTranscription?.text) {
          callbacks.onActivity();
          callbacks.onTranscript("JESSY", sc.outputTranscription.text);
        }
        for (const part of sc?.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            callbacks.onActivity();
            audio.playPcm24kBase64(part.inlineData.data, (playing) => {
              callbacks.onSpeakingChange(playing);
            });
          }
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
      onerror: () => {
        callbacks.onError("การเชื่อมต่อเสียงขัดข้อง กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ");
      },
      onclose: () => {
        callbacks.onClosed();
      },
    },
  });

  return liveSession;
}
