import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import {
  buildJessyContextWindowCompressionConfig,
  buildJessyLiveToolDeclarations,
  buildJessyRealtimeInputConfig,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import {
  isFatalLiveCloseReason,
  isPureForeignScriptNoise,
} from "@/domain/jessy-live-recovery";
import {
  createOutputCollapseTracker,
  sanitizeLiveTranscriptChunk,
} from "@/domain/jessy-live-transcript";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { fetchLiveVoiceSessionMeta, formatLiveCloseReason } from "./jessy-live-session-meta";
import { createLiveToolDispatcher } from "./jessy-live-tool-dispatcher";
import {
  executeJessyLiveToolCall,
  type LiveCreatedOrder,
  type LiveQuoteSnapshot,
} from "./jessy-live-tools";

export { fetchLiveVoiceSessionMeta, formatLiveCloseReason };

const DEFAULT_GREETING_PROMPT = "เริ่มทักทายลูกค้าสั้นๆ เป็นภาษาไทยตอนนี้เลยค่ะ";

export interface ConnectJessyLiveCallbacks {
  getOrderState: () => LiveVoiceOrderState;
  onSetupComplete: () => void;
  onSpeakingChange: (speaking: boolean) => void;
  onActivity: () => void;
  onTranscript: (speaker: "USER" | "JESSY" | "SYSTEM", text: string) => void;
  onTurnComplete: () => void;
  onResponseProgress?: () => void;
  onGoAway?: () => void;
  onUsageMetadata?: (usage: unknown) => void;
  onOutputCollapse?: () => void;
  onStateChange: (next: LiveVoiceOrderState, quote: LiveQuoteSnapshot | null) => void;
  onOrderCreated: (order: LiveCreatedOrder) => void;
  onError: (message: string) => void;
  onClosed: (reasonMessage: string | null, isFatal: boolean) => void;
}

export interface ConnectedJessyLiveHandle {
  session: Session;
  clearPendingCaptions: () => void;
}

export async function connectJessyLiveSession(params: {
  meta: LiveVoiceSessionResponse;
  audio: LivePcmAudioController;
  initialUserPrompt?: string;
  silentHandoffPrompt?: string;
  callbacks: ConnectJessyLiveCallbacks;
}): Promise<ConnectedJessyLiveHandle> {
  const { meta, audio, initialUserPrompt, silentHandoffPrompt, callbacks } = params;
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
    if (delayMs <= 40) { fn(); return; }
    const id = window.setTimeout(() => { captionTimers.delete(id); fn(); }, delayMs);
    captionTimers.add(id);
  };

  const collapseTracker = createOutputCollapseTracker();
  let liveSession: Session | null = null;
  let greeted = false;
  let collapseTriggered = false;
  const toolDispatcher = createLiveToolDispatcher({
    executeCall: (call) =>
      executeJessyLiveToolCall({
        call,
        sessionMeta: meta,
        currentState: callbacks.getOrderState(),
        onStateChange: callbacks.onStateChange,
        onOrderCreated: callbacks.onOrderCreated,
      }),
    sendToolResponse: (functionResponses) => {
      liveSession?.sendToolResponse({ functionResponses });
    },
    isClosed: () => collapseTriggered,
  });

  liveSession = await ai.live.connect({
    model: meta.model,
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: meta.voiceName } } },
      systemInstruction: { parts: [{ text: meta.systemInstruction }] },
      tools: [{ functionDeclarations: buildJessyLiveToolDeclarations() }],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      realtimeInputConfig: buildJessyRealtimeInputConfig(),
      contextWindowCompression: buildJessyContextWindowCompressionConfig(),
      temperature: 0.4,
    },
    callbacks: {
      onmessage: (msg: LiveServerMessage) => {
        if (msg.usageMetadata) callbacks.onUsageMetadata?.(msg.usageMetadata);
        if (collapseTriggered) return;
        if (msg.goAway) {
          collapseTriggered = true;
          clearPendingCaptions();
          toolDispatcher.reset();
          callbacks.onGoAway?.();
          return;
        }
        if (msg.toolCallCancellation?.ids?.length) {
          toolDispatcher.cancelIds(msg.toolCallCancellation.ids);
        }

        if (msg.setupComplete && !greeted) {
          greeted = true;
          callbacks.onSetupComplete();
          try {
            const promptText = silentHandoffPrompt ?? initialUserPrompt ?? DEFAULT_GREETING_PROMPT;
            liveSession?.sendClientContent({
              turns: [{ role: "user", parts: [{ text: promptText }] }],
              turnComplete: !silentHandoffPrompt,
            });
          } catch { /* ignore if closing */ }
        }
        const sc = msg.serverContent;
        if (sc?.interrupted) {
          collapseTracker.reset();
          clearPendingCaptions();
          audio.interruptPlayback((playing) => callbacks.onSpeakingChange(playing));
          callbacks.onTurnComplete();
        }
        for (const part of sc?.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            callbacks.onActivity();
            callbacks.onResponseProgress?.();
            audio.playPcm24kBase64(part.inlineData.data, (playing) => {
              callbacks.onSpeakingChange(playing);
            });
          }
        }
        if (sc?.inputTranscription?.text) {
          const { cleanText } = sanitizeLiveTranscriptChunk(sc.inputTranscription.text);
          if (cleanText && !isPureForeignScriptNoise(cleanText)) {
            callbacks.onActivity();
            callbacks.onTranscript("USER", cleanText);
          }
        }
        if (sc?.outputTranscription?.text) {
          const inspected = collapseTracker.inspect(sc.outputTranscription.text);
          if (inspected.collapsed) {
            collapseTriggered = true;
            clearPendingCaptions();
            audio.interruptPlayback((playing) => callbacks.onSpeakingChange(playing));
            callbacks.onOutputCollapse?.();
            return;
          }
          if (inspected.cleanText) {
            callbacks.onActivity();
            callbacks.onResponseProgress?.();
            const chunk = inspected.cleanText;
            const syncDelay = Math.max(0, audio.getQueuedPlaybackMs() - 260);
            scheduleSynced(syncDelay, () => callbacks.onTranscript("JESSY", chunk));
          }
        }
        if (sc?.turnComplete) {
          collapseTracker.reset();
          callbacks.onResponseProgress?.();
          const endDelay = Math.max(0, audio.getQueuedPlaybackMs() - 120);
          scheduleSynced(endDelay, () => callbacks.onTurnComplete());
        }
        if (msg.toolCall?.functionCalls?.length) {
          callbacks.onActivity();
          callbacks.onResponseProgress?.();
          void toolDispatcher.dispatch(msg.toolCall.functionCalls);
        }
      },
      onerror: (ev: ErrorEvent) => {
        clearPendingCaptions();
        const detail = ev.message?.trim();
        callbacks.onError(detail ? `การเชื่อมต่อเสียงขัดข้อง: ${detail}` : "การเชื่อมต่อเสียงขัดข้อง กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ");
      },
      onclose: (ev: CloseEvent) => {
        clearPendingCaptions();
        callbacks.onClosed(formatLiveCloseReason(ev), isFatalLiveCloseReason(ev));
      },
    },
  });

  return { session: liveSession, clearPendingCaptions };
}
