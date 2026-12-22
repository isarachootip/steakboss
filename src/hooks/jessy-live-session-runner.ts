import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import { LIVE_RESPONSE_WATCHDOG_MS } from "@/domain/gemini-resilience";
import {
  MAX_LIVE_AUTO_RECOVERY_ATTEMPTS,
  shouldTriggerProactiveRollover,
} from "@/domain/jessy-live-recovery";
import { clearLiveVoiceSnapshot } from "@/domain/jessy-live-snapshot";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { connectJessyLiveSession } from "./jessy-live-connector";
import { logLiveDiag } from "./jessy-live-diagnostics";
import { reconnectManagedJessyLiveSocket } from "./jessy-live-reconnect";
import {
  RECOVERY_NOTICE,
  type LiveRecoveryReason,
  type LiveSessionRunnerDeps,
  type ManagedSocketMode,
} from "./jessy-live-runner-types";
import type { LiveCreatedOrder } from "./jessy-live-tools";

export type { LiveSessionRunnerDeps, ManagedSocketMode } from "./jessy-live-runner-types";

export async function openManagedJessyLiveSocket(
  deps: LiveSessionRunnerDeps,
  meta: LiveVoiceSessionResponse,
  audio: LivePcmAudioController,
  mode: ManagedSocketMode = {}
): Promise<void> {
  const mySeq = ++deps.sessionSeqRef.current;
  const socketOpenedAt = Date.now();
  let lastPromptTokens = 0;
  let rolloverPending = false;
  let isSubmittingOrder = false;
  let submittedOrder: LiveCreatedOrder | null = null;

  const isCurrent = () => mySeq === deps.sessionSeqRef.current;
  const failSession = (msg: string) => {
    deps.stopResources();
    deps.setError(msg);
    deps.setStatus("ERROR");
  };

  const startReconnect = (silent: boolean, useResumptionHandle: boolean) => {
    deps.sessionSeqRef.current += 1;
    deps.forceReleasePtt();
    deps.closeSocketOnly();
    deps.setStatus("CONNECTING");
    void reconnectManagedJessyLiveSocket({
      deps, silent, useResumptionHandle, openSocket: openManagedJessyLiveSocket, failSession,
    });
  };

  const triggerAutoRecovery = (reason: LiveRecoveryReason) => {
    if (!isCurrent() || deps.closingByUserRef.current) return;
    deps.clearWatchdog();
    const isCountedFailure = reason !== "manual" && reason !== "modeSwitch";
    if (isCountedFailure && deps.recoveryCountRef.current >= MAX_LIVE_AUTO_RECOVERY_ATTEMPTS) {
      failSession("สัญญาณเสียง AI ขัดข้องซ้ำ กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ");
      return;
    }
    if (isCountedFailure) deps.recoveryCountRef.current += 1;
    const useHandle = reason === "goAway" || reason === "disconnect";
    const silent = reason === "modeSwitch" || (useHandle && Boolean(deps.resumptionHandleRef.current));
    logLiveDiag(reason === "modeSwitch" ? "mode_switch" : "recovery", {
      reason, talkMode: deps.talkModeRef.current, useResumptionHandle: useHandle,
      hasHandle: Boolean(deps.resumptionHandleRef.current), recoveryAttempt: deps.recoveryCountRef.current,
    });
    deps.pushTranscript("SYSTEM", RECOVERY_NOTICE[reason]);
    startReconnect(silent, useHandle);
  };

  const performSilentRollover = () => {
    if (rolloverPending || !isCurrent() || deps.closingByUserRef.current) return;
    rolloverPending = true;
    logLiveDiag("rollover", {
      socketAgeMs: Date.now() - socketOpenedAt, lastPromptTokens,
      hasHandle: Boolean(deps.resumptionHandleRef.current),
    });
    deps.clearWatchdog();
    startReconnect(true, true);
  };

  deps.manualRefreshRef.current = () => triggerAutoRecovery("manual");
  deps.switchTalkModeRef.current = (nextMode) => {
    deps.talkModeRef.current = nextMode;
    triggerAutoRecovery("modeSwitch");
  };
  deps.triggerWatchdogRef.current = () => {
    deps.clearWatchdog();
    deps.watchdogTimerRef.current = window.setTimeout(() => {
      if (isCurrent() && !deps.isSpeakingRef.current && !isSubmittingOrder) triggerAutoRecovery("watchdog");
    }, LIVE_RESPONSE_WATCHDOG_MS);
  };

  const handle = await connectJessyLiveSession({
    meta,
    audio,
    initialUserPrompt: mode.initialUserPrompt,
    suppressInitialGreeting: mode.suppressInitialGreeting,
    sessionResumptionHandle: mode.sessionResumptionHandle,
    callbacks: {
      getOrderState: () => deps.orderStateRef.current,
      isOrderSubmitting: () => isSubmittingOrder,
      getCreatedOrder: () => submittedOrder,
      onSetupComplete: () => {
        if (!isCurrent()) return;
        deps.setupReadyRef.current = true;
        deps.lastActivityAtRef.current = Date.now();
        deps.setStatus("LISTENING");
        if (!mode.suppressInitialGreeting) {
          deps.pushTranscript(
            "SYSTEM",
            mode.isRecovery
              ? "เชื่อมต่อสายใหม่เรียบร้อยแล้ว คุยต่อจากเดิมได้เลยค่ะ"
              : "เชื่อมต่อสายคุยสดกับน้อง Jessy แล้ว พูดหรือพิมพ์สั่งสเต๊กได้เลยค่ะ 🥩"
          );
        }
      },
      onResumptionUpdate: (newHandle, resumable) => {
        if (isCurrent() && resumable && newHandle) deps.resumptionHandleRef.current = newHandle;
      },
      onSpeakingChange: (playing) => {
        if (!isCurrent()) return;
        deps.isSpeakingRef.current = playing;
        deps.setStatus((cur) => (cur === "ORDERED" || isSubmittingOrder ? cur : playing ? "SPEAKING" : "LISTENING"));
      },
      onActivity: () => { deps.lastActivityAtRef.current = Date.now(); },
      onTranscript: (speaker, text) => { if (isCurrent()) deps.pushTranscript(speaker, text); },
      onTurnComplete: () => {
        if (!isCurrent()) return;
        deps.clearWatchdog();
        deps.startNewBubbleRef.current = true;
        deps.usageTrackerRef.current?.flushIncremental();
        if (!isSubmittingOrder && shouldTriggerProactiveRollover({ socketAgeMs: Date.now() - socketOpenedAt, lastPromptTokens })) {
          performSilentRollover();
        }
      },
      onResponseProgress: () => { deps.clearWatchdog(); },
      onGoAway: () => triggerAutoRecovery("goAway"),
      onUsageMetadata: (usage) => {
        deps.usageTrackerRef.current?.recordUsageMetadata(usage);
        const counts = extractGeminiUsageMetadata(usage);
        if (counts && counts.promptTokens > 0) {
          lastPromptTokens = counts.promptTokens;
          logLiveDiag("usage", {
            promptTokens: counts.promptTokens,
            outputTokens: counts.outputTokens,
            socketAgeSec: Math.round((Date.now() - socketOpenedAt) / 1000),
          });
        }
      },
      onOutputCollapse: () => triggerAutoRecovery("collapse"),
      onStateChange: (next, quote) => {
        deps.orderStateRef.current = next;
        deps.setOrderState(next);
        deps.setQuote(quote);
      },
      onOrderSubmittingChange: (submitting) => {
        if (!isCurrent()) return;
        isSubmittingOrder = submitting;
        if (submitting) {
          deps.setStatus("SUBMITTING");
          deps.pushTranscript("SYSTEM", "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่ค่ะ...");
        } else {
          deps.setStatus((cur) => (cur === "ORDERED" ? cur : deps.isSpeakingRef.current ? "SPEAKING" : "LISTENING"));
        }
      },
      onOrderCreated: (ord) => {
        submittedOrder = ord;
        isSubmittingOrder = false;
        clearLiveVoiceSnapshot();
        deps.setCreatedOrder(ord);
        deps.setStatus("ORDERED");
        deps.pushTranscript("SYSTEM", `สร้างออเดอร์ ${ord.orderNo} เรียบร้อยแล้วค่ะ`);
      },
      onError: (msg) => {
        if (!isCurrent()) return;
        if (!deps.closingByUserRef.current && deps.audioRef.current) { triggerAutoRecovery("disconnect"); return; }
        failSession(msg);
      },
      onClosed: (reason, isFatal) => {
        if (!isCurrent()) return;
        if (!deps.closingByUserRef.current && !isFatal && reason && deps.audioRef.current) { triggerAutoRecovery("disconnect"); return; }
        if (!deps.closingByUserRef.current && reason) { failSession(reason); return; }
        deps.stopResources();
        deps.setStatus((cur) => (cur === "ORDERED" || cur === "ERROR" ? cur : "IDLE"));
      },
    },
  });

  if (!isCurrent() || deps.closingByUserRef.current) {
    handle.clearPendingTimers();
    try { handle.session.close(); } catch { /* ignore */ }
    return;
  }
  deps.liveHandleRef.current = handle;
}
