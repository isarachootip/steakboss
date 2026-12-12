import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import { LIVE_RESPONSE_WATCHDOG_MS } from "@/domain/gemini-resilience";
import {
  buildLiveOrderResumePrompt, buildLiveResumeContext, buildLiveSilentHandoffPrompt,
  MAX_LIVE_AUTO_RECOVERY_ATTEMPTS, shouldTriggerProactiveRollover,
} from "@/domain/jessy-live-recovery";
import { clearLiveVoiceSnapshot } from "@/domain/jessy-live-snapshot";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { connectJessyLiveSession, fetchLiveVoiceSessionMeta } from "./jessy-live-connector";
import {
  RECOVERY_NOTICE, type LiveRecoveryReason, type LiveSessionRunnerDeps, type ManagedSocketMode,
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

  const reconnectWithFreshMeta = (silent: boolean) => {
    void (async () => {
      try {
        const resumeContext = buildLiveResumeContext(
          deps.orderStateRef.current,
          deps.sessionMetaRef.current?.catalog ?? [],
          deps.transcriptRef.current
        );
        const freshMeta = await fetchLiveVoiceSessionMeta({
          resume: deps.usageTrackerRef.current?.getResumeCredentials(),
          resumeContext,
        });
        if (deps.closingByUserRef.current || !deps.audioRef.current) return;
        deps.usageTrackerRef.current?.attachSession(freshMeta);
        deps.sessionMetaRef.current = freshMeta;
        deps.setSessionMeta(freshMeta);
        const nextMode: ManagedSocketMode = silent
          ? { silentHandoffPrompt: buildLiveSilentHandoffPrompt(deps.orderStateRef.current, freshMeta.catalog, deps.transcriptRef.current) }
          : { initialUserPrompt: buildLiveOrderResumePrompt(deps.orderStateRef.current, freshMeta.catalog, deps.transcriptRef.current), isRecovery: true };
        await openManagedJessyLiveSocket(deps, freshMeta, deps.audioRef.current, nextMode);
      } catch (err) {
        if (!deps.closingByUserRef.current) {
          failSession(err instanceof Error ? err.message : "เชื่อมต่อสายใหม่ไม่สำเร็จ กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ");
        }
      }
    })();
  };

  const triggerAutoRecovery = (reason: LiveRecoveryReason) => {
    if (!isCurrent() || deps.closingByUserRef.current) return;
    deps.clearWatchdog();
    if (reason !== "manual" && deps.recoveryCountRef.current >= MAX_LIVE_AUTO_RECOVERY_ATTEMPTS) {
      failSession("สัญญาณเสียง AI ขัดข้องซ้ำ กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ");
      return;
    }
    if (reason !== "manual") deps.recoveryCountRef.current += 1;
    deps.sessionSeqRef.current += 1;
    deps.closeSocketOnly();
    deps.setStatus("CONNECTING");
    deps.pushTranscript("SYSTEM", RECOVERY_NOTICE[reason]);
    reconnectWithFreshMeta(false);
  };

  const performSilentRollover = () => {
    if (rolloverPending || !isCurrent() || deps.closingByUserRef.current) return;
    rolloverPending = true;
    deps.clearWatchdog();
    deps.sessionSeqRef.current += 1;
    deps.closeSocketOnly();
    reconnectWithFreshMeta(true);
  };

  deps.manualRefreshRef.current = () => triggerAutoRecovery("manual");
  deps.triggerWatchdogRef.current = () => {
    deps.clearWatchdog();
    deps.watchdogTimerRef.current = window.setTimeout(() => {
      if (isCurrent() && !deps.isSpeakingRef.current && !isSubmittingOrder) {
        triggerAutoRecovery("watchdog");
      }
    }, LIVE_RESPONSE_WATCHDOG_MS);
  };

  const handle = await connectJessyLiveSession({
    meta,
    audio,
    initialUserPrompt: mode.initialUserPrompt,
    silentHandoffPrompt: mode.silentHandoffPrompt,
    callbacks: {
      getOrderState: () => deps.orderStateRef.current,
      isOrderSubmitting: () => isSubmittingOrder,
      getCreatedOrder: () => submittedOrder,
      onSetupComplete: () => {
        if (!isCurrent()) return;
        deps.setupReadyRef.current = true;
        deps.lastActivityAtRef.current = Date.now();
        deps.setStatus("LISTENING");
        if (!mode.silentHandoffPrompt) {
          deps.pushTranscript(
            "SYSTEM",
            mode.isRecovery
              ? "เชื่อมต่อสายใหม่เรียบร้อยแล้ว คุยต่อจากเดิมได้เลยค่ะ"
              : "เชื่อมต่อสายคุยสดกับน้อง Jessy แล้ว พูดหรือพิมพ์สั่งสเต๊กได้เลยค่ะ 🥩"
          );
        }
      },
      onSpeakingChange: (playing) => {
        if (!isCurrent()) return;
        deps.isSpeakingRef.current = playing;
        deps.setStatus((cur) => (cur === "ORDERED" || isSubmittingOrder ? cur : playing ? "SPEAKING" : "LISTENING"));
      },
      onActivity: () => { deps.lastActivityAtRef.current = Date.now(); },
      onTranscript: (speaker, text) => { if (isCurrent()) deps.pushTranscript(speaker, text); },
      onTurnComplete: () => {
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
        if (counts && counts.promptTokens > 0) lastPromptTokens = counts.promptTokens;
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
    handle.clearPendingCaptions();
    try { handle.session.close(); } catch { /* ignore */ }
    return;
  }
  deps.liveHandleRef.current = handle;
}
