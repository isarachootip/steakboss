import { GoogleGenAI, type LiveServerMessage, type Session } from "@google/genai";
import { isFatalLiveCloseReason, isPureForeignScriptNoise } from "@/domain/jessy-live-recovery";
import { createOutputCollapseTracker, sanitizeLiveTranscriptChunk } from "@/domain/jessy-live-transcript";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { createLiveCaptionScheduler } from "./jessy-live-caption-scheduler";
import { logLiveDiag } from "./jessy-live-diagnostics";
import type { ConnectJessyLiveCallbacks, ConnectedJessyLiveHandle } from "./jessy-live-runner-types";
import {
  buildLiveConnectConfig,
  fetchLiveVoiceSessionMeta,
  formatLiveCloseReason,
  resolveLiveGreetingPrompt,
} from "./jessy-live-session-meta";
import { createLiveToolDispatcher } from "./jessy-live-tool-dispatcher";
import { executeJessyLiveToolCall } from "./jessy-live-tools";

export { fetchLiveVoiceSessionMeta, formatLiveCloseReason };
export type { ConnectJessyLiveCallbacks, ConnectedJessyLiveHandle };

export async function connectJessyLiveSession(params: {
  meta: LiveVoiceSessionResponse;
  audio: LivePcmAudioController;
  initialUserPrompt?: string;
  suppressInitialGreeting?: boolean;
  sessionResumptionHandle?: string;
  callbacks: ConnectJessyLiveCallbacks;
}): Promise<ConnectedJessyLiveHandle> {
  const { meta, audio, initialUserPrompt, suppressInitialGreeting, sessionResumptionHandle, callbacks } = params;
  const ai = new GoogleGenAI({ apiKey: meta.token, httpOptions: { apiVersion: meta.apiVersion } });
  const scheduler = createLiveCaptionScheduler();
  const collapseTracker = createOutputCollapseTracker();
  let liveSession: Session | null = null;
  let greeted = false;
  let collapseTriggered = false;
  let turnProducedOutput = false;

  const toolDispatcher = createLiveToolDispatcher({
    executeCall: (call) =>
      executeJessyLiveToolCall({
        call,
        sessionMeta: meta,
        currentState: callbacks.getOrderState(),
        isOrderSubmitting: callbacks.isOrderSubmitting,
        getCreatedOrder: callbacks.getCreatedOrder,
        submitOrderUnified: callbacks.submitOrderUnified,
        onStateChange: callbacks.onStateChange,
        onOrderSubmittingChange: callbacks.onOrderSubmittingChange,
        onOrderCreated: callbacks.onOrderCreated,
      }),
    sendToolResponse: (functionResponses) => liveSession?.sendToolResponse({ functionResponses }),
    onToolResponseSent: (names) => callbacks.onToolResponseSent?.(names),
    isClosed: () => collapseTriggered,
  });

  logLiveDiag("connect_start", {
    model: meta.model,
    talkMode: meta.talkMode,
    promptChars: meta.systemInstruction.length,
    catalogCount: meta.catalog.length,
    resumingHandle: Boolean(sessionResumptionHandle),
    suppressGreeting: Boolean(suppressInitialGreeting),
  });

  liveSession = await ai.live.connect({
    model: meta.model,
    config: buildLiveConnectConfig(meta, sessionResumptionHandle),
    callbacks: {
      onmessage: (msg: LiveServerMessage) => {
        if (msg.usageMetadata) callbacks.onUsageMetadata?.(msg.usageMetadata);
        if (msg.sessionResumptionUpdate) {
          const newHandle = msg.sessionResumptionUpdate.newHandle?.trim() || null;
          const resumable = Boolean(msg.sessionResumptionUpdate.resumable);
          logLiveDiag("resumption_update", { resumable, hasHandle: Boolean(newHandle) });
          callbacks.onResumptionUpdate?.(newHandle, resumable);
        }
        if (collapseTriggered) return;
        if (msg.goAway) {
          collapseTriggered = true;
          scheduler.clearAllTimers();
          toolDispatcher.reset();
          callbacks.onGoAway?.();
          return;
        }
        if (msg.toolCallCancellation?.ids?.length) toolDispatcher.cancelIds(msg.toolCallCancellation.ids);

        if (msg.setupComplete && !greeted) {
          greeted = true;
          logLiveDiag("setup_complete", {
            model: meta.model,
            talkMode: meta.talkMode,
            resumed: Boolean(sessionResumptionHandle),
          });
          callbacks.onSetupComplete();
          const shouldSendPrompt =
            Boolean(initialUserPrompt) || (!suppressInitialGreeting && !sessionResumptionHandle);
          if (shouldSendPrompt) {
            const promptText = resolveLiveGreetingPrompt(meta, initialUserPrompt);
            try {
              liveSession?.sendClientContent({
                turns: [{ role: "user", parts: [{ text: promptText }] }],
                turnComplete: true,
              });
            } catch { /* ignore if closing */ }
          }
        }
        const sc = msg.serverContent;
        if (sc?.interrupted) {
          turnProducedOutput = false;
          collapseTracker.reset();
          scheduler.flushPendingCaptions();
          audio.interruptPlayback((playing) => callbacks.onSpeakingChange(playing));
          scheduler.scheduleTurnComplete(0, () => callbacks.onTurnComplete());
        }
        for (const part of sc?.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            turnProducedOutput = true;
            callbacks.onActivity();
            callbacks.onResponseProgress?.();
            audio.playPcm24kBase64(part.inlineData.data, (playing) => callbacks.onSpeakingChange(playing));
          }
        }
        if (sc?.inputTranscription?.text) {
          const { cleanText } = sanitizeLiveTranscriptChunk(sc.inputTranscription.text);
          if (cleanText) {
            callbacks.onActivity();
            if (isPureForeignScriptNoise(cleanText)) callbacks.onUnintelligibleInput?.();
            else callbacks.onTranscript("USER", cleanText);
          }
        }
        if (sc?.outputTranscription?.text) {
          const inspected = collapseTracker.inspect(sc.outputTranscription.text);
          if (inspected.collapsed) {
            collapseTriggered = true;
            scheduler.clearAllTimers();
            audio.interruptPlayback((playing) => callbacks.onSpeakingChange(playing));
            callbacks.onOutputCollapse?.();
            return;
          }
          if (inspected.cleanText) {
            turnProducedOutput = true;
            callbacks.onActivity();
            callbacks.onResponseProgress?.();
            const chunk = inspected.cleanText;
            const syncDelay = Math.max(0, audio.getQueuedPlaybackMs() - 260);
            scheduler.scheduleCaption(syncDelay, () => callbacks.onTranscript("JESSY", chunk));
          }
        }
        if (sc?.turnComplete) {
          const producedOutput = turnProducedOutput;
          turnProducedOutput = false;
          collapseTracker.reset();
          if (producedOutput) callbacks.onResponseProgress?.();
          else callbacks.onEmptyTurn?.();
          const endDelay = Math.max(0, audio.getQueuedPlaybackMs() - 120);
          scheduler.scheduleTurnComplete(endDelay, () => callbacks.onTurnComplete(producedOutput));
        }
        if (msg.toolCall?.functionCalls?.length) {
          turnProducedOutput = true;
          logLiveDiag("tool_call", { names: msg.toolCall.functionCalls.map((c) => c.name) });
          callbacks.onActivity();
          callbacks.onResponseProgress?.();
          void toolDispatcher.dispatch(msg.toolCall.functionCalls);
        }
      },
      onerror: (ev: ErrorEvent) => {
        scheduler.clearAllTimers();
        const detail = ev.message?.trim();
        logLiveDiag("error", { detail: detail || "unknown" });
        callbacks.onError(
          detail ? `การเชื่อมต่อเสียงขัดข้อง: ${detail}` : "การเชื่อมต่อเสียงขัดข้อง กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ"
        );
      },
      onclose: (ev: CloseEvent) => {
        scheduler.clearAllTimers();
        logLiveDiag("close", { code: ev.code, reason: ev.reason });
        callbacks.onClosed(formatLiveCloseReason(ev), isFatalLiveCloseReason(ev));
      },
    },
  });

  return {
    session: liveSession,
    flushPendingCaptions: scheduler.flushPendingCaptions,
    clearPendingTimers: scheduler.clearAllTimers,
  };
}
