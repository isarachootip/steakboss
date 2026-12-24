import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import { LIVE_RESPONSE_WATCHDOG_MS } from "@/domain/gemini-resilience";
import { shouldTriggerProactiveRollover } from "@/domain/jessy-live-recovery";
import { clearLiveVoiceSnapshot } from "@/domain/jessy-live-snapshot";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { createLiveConfirmationGuard } from "./jessy-live-confirmation-guard";
import { connectJessyLiveSession } from "./jessy-live-connector";
import { logLiveDiag } from "./jessy-live-diagnostics";
import { createRunnerEmptyTurnHandler } from "./jessy-live-empty-turn-handler";
import type { LiveSessionRunnerDeps, ManagedSocketMode } from "./jessy-live-runner-types";
import { createManagedSocketRecovery } from "./jessy-live-session-recovery";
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
  let localSubmitting = false;
  let localCreatedOrder: LiveCreatedOrder | null = null;

  const isCurrent = () => mySeq === deps.sessionSeqRef.current;
  const isSubmitting = () => Boolean(deps.getIsOrderSubmittingRef?.current || localSubmitting);
  const getCreated = () => deps.getCreatedOrderRef?.current ?? localCreatedOrder;

  const confirmGuard = createLiveConfirmationGuard({
    getTranscript: () => deps.transcriptRef.current,
    getItemCount: () => deps.orderStateRef.current.items.length,
    hasCreatedOrder: () => Boolean(getCreated()),
    isSubmitting,
    isCurrent,
    onTrigger: () => {
      logLiveDiag("confirmation_guard_trigger", { itemCount: deps.orderStateRef.current.items.length });
      void deps.submitOrderUnifiedRef?.current?.("AUTO_GUARD");
    },
  });

  let emptyTurnReset: () => void = () => {};
  const { failSession, triggerAutoRecovery, performSilentRollover } = createManagedSocketRecovery({
    deps, isCurrent, openSocket: openManagedJessyLiveSocket,
    onBeforeReset: () => { confirmGuard.cancel(); emptyTurnReset(); },
  });

  const emptyTurnHandler = createRunnerEmptyTurnHandler({
    deps, isCurrent, isSubmitting,
    hasCreatedOrder: () => Boolean(getCreated()),
    cancelConfirmGuard: confirmGuard.cancel,
    triggerReconnect: () => triggerAutoRecovery("watchdog"),
  });
  emptyTurnReset = emptyTurnHandler.reset;

  deps.manualRefreshRef.current = () => triggerAutoRecovery("manual");
  deps.switchTalkModeRef.current = (nextMode) => {
    deps.talkModeRef.current = nextMode;
    triggerAutoRecovery("modeSwitch");
  };
  deps.triggerWatchdogRef.current = () => {
    deps.clearWatchdog();
    confirmGuard.scheduleIfEligible();
    deps.watchdogTimerRef.current = window.setTimeout(() => {
      if (isCurrent() && !deps.isSpeakingRef.current && !isSubmitting()) triggerAutoRecovery("watchdog");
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
      isOrderSubmitting: isSubmitting,
      getCreatedOrder: getCreated,
      submitOrderUnified: deps.submitOrderUnifiedRef?.current
        ? (src) => { confirmGuard.cancel(); return deps.submitOrderUnifiedRef!.current!(src); }
        : undefined,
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
        if (playing) confirmGuard.cancel();
        deps.isSpeakingRef.current = playing;
        deps.setStatus((cur) => (cur === "ORDERED" || isSubmitting() ? cur : playing ? "SPEAKING" : "LISTENING"));
      },
      onActivity: () => { deps.lastActivityAtRef.current = Date.now(); },
      onTranscript: (speaker, text) => {
        if (!isCurrent()) return;
        deps.pushTranscript(speaker, text);
        if (speaker === "USER") confirmGuard.scheduleIfEligible();
        if (speaker === "JESSY") confirmGuard.cancel();
      },
      onTurnComplete: (producedOutput = true) => {
        if (!isCurrent()) return;
        deps.startNewBubbleRef.current = true;
        deps.usageTrackerRef.current?.flushIncremental();
        if (!producedOutput) return;
        deps.clearWatchdog();
        deps.setStatus((cur) => (cur === "THINKING" ? "LISTENING" : cur));
        if (!isSubmitting() && shouldTriggerProactiveRollover({ socketAgeMs: Date.now() - socketOpenedAt, lastPromptTokens })) {
          performSilentRollover(socketOpenedAt, lastPromptTokens);
        }
      },
      onResponseProgress: () => { emptyTurnHandler.markRealOutput(); confirmGuard.cancel(); deps.clearWatchdog(); },
      onEmptyTurn: () => {
        if (!isCurrent()) return;
        logLiveDiag("empty_turn", { itemCount: deps.orderStateRef.current.items.length });
        emptyTurnHandler.handleEmptyTurn();
      },
      onUnintelligibleInput: () => { if (isCurrent()) emptyTurnHandler.handleUnintelligibleInput(); },
      onToolResponseSent: () => {
        if (!isCurrent() || isSubmitting() || getCreated()) return;
        deps.triggerWatchdogRef.current?.();
      },
      onGoAway: () => triggerAutoRecovery("goAway"),
      onUsageMetadata: (usage) => {
        deps.usageTrackerRef.current?.recordUsageMetadata(usage);
        const counts = extractGeminiUsageMetadata(usage);
        if (counts && counts.promptTokens > 0) {
          lastPromptTokens = counts.promptTokens;
          logLiveDiag("usage", {
            promptTokens: counts.promptTokens, outputTokens: counts.outputTokens,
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
        localSubmitting = submitting;
        if (submitting) confirmGuard.cancel();
        deps.setStatus((cur) =>
          submitting ? "SUBMITTING" : cur === "ORDERED" ? cur : deps.isSpeakingRef.current ? "SPEAKING" : "LISTENING"
        );
      },
      onOrderCreated: (ord) => {
        confirmGuard.cancel();
        localCreatedOrder = ord;
        localSubmitting = false;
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
        confirmGuard.cancel();
        if (!deps.closingByUserRef.current && !isFatal && reason && deps.audioRef.current) { triggerAutoRecovery("disconnect"); return; }
        if (!deps.closingByUserRef.current && reason) { failSession(reason); return; }
        deps.stopResources();
        deps.setStatus((cur) => (cur === "ORDERED" || cur === "ERROR" ? cur : "IDLE"));
      },
    },
  });

  if (!isCurrent() || deps.closingByUserRef.current) {
    confirmGuard.cancel();
    handle.clearPendingTimers();
    try { handle.session.close(); } catch { /* ignore */ }
    return;
  }
  deps.liveHandleRef.current = handle;
}
