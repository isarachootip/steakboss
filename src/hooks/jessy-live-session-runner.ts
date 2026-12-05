import type { MutableRefObject } from "react";
import { LIVE_RESPONSE_WATCHDOG_MS } from "@/domain/gemini-resilience";
import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import {
  buildLiveOrderResumePrompt,
  MAX_LIVE_AUTO_RECOVERY_ATTEMPTS,
} from "@/domain/jessy-live-recovery";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import {
  connectJessyLiveSession,
  fetchLiveVoiceSessionMeta,
  type ConnectedJessyLiveHandle,
} from "./jessy-live-connector";
import type { LiveCreatedOrder, LiveQuoteSnapshot } from "./jessy-live-tools";
import type { JessyLiveUsageTracker } from "./jessy-live-usage-tracker";
import type { LiveVoiceStatus } from "./useJessyLiveVoice";

export interface LiveSessionRunnerDeps {
  liveHandleRef: MutableRefObject<ConnectedJessyLiveHandle | null>;
  audioRef: MutableRefObject<LivePcmAudioController | null>;
  orderStateRef: MutableRefObject<LiveVoiceOrderState>;
  sessionMetaRef: MutableRefObject<LiveVoiceSessionResponse | null>;
  usageTrackerRef: MutableRefObject<JessyLiveUsageTracker | null>;
  lastActivityAtRef: MutableRefObject<number>;
  isSpeakingRef: MutableRefObject<boolean>;
  setupReadyRef: MutableRefObject<boolean>;
  closingByUserRef: MutableRefObject<boolean>;
  startNewBubbleRef: MutableRefObject<boolean>;
  sessionSeqRef: MutableRefObject<number>;
  recoveryCountRef: MutableRefObject<number>;
  watchdogTimerRef: MutableRefObject<number | null>;
  triggerWatchdogRef: MutableRefObject<(() => void) | null>;
  clearWatchdog: () => void;
  closeSocketOnly: () => void;
  stopResources: () => void;
  pushTranscript: (speaker: LiveTranscriptItem["speaker"], raw: string) => void;
  setStatus: (updater: LiveVoiceStatus | ((cur: LiveVoiceStatus) => LiveVoiceStatus)) => void;
  setSessionMeta: (meta: LiveVoiceSessionResponse) => void;
  setOrderState: (next: LiveVoiceOrderState) => void;
  setQuote: (quote: LiveQuoteSnapshot | null) => void;
  setCreatedOrder: (order: LiveCreatedOrder) => void;
  setError: (msg: string | null) => void;
}

export async function openManagedJessyLiveSocket(
  deps: LiveSessionRunnerDeps,
  meta: LiveVoiceSessionResponse,
  audio: LivePcmAudioController,
  resumePrompt?: string,
  isRecovery: boolean = false
): Promise<void> {
  const mySeq = ++deps.sessionSeqRef.current;

  const triggerAutoRecovery = (reason: "collapse" | "goAway" | "watchdog") => {
    if (mySeq !== deps.sessionSeqRef.current || deps.closingByUserRef.current) return;
    deps.clearWatchdog();
    if (deps.recoveryCountRef.current >= MAX_LIVE_AUTO_RECOVERY_ATTEMPTS) {
      deps.stopResources();
      deps.setError("สัญญาณเสียง AI ขัดข้องซ้ำ กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ");
      deps.setStatus("ERROR");
      return;
    }
    deps.recoveryCountRef.current += 1;
    deps.sessionSeqRef.current += 1;
    deps.closeSocketOnly();
    deps.setStatus("CONNECTING");
    const notice =
      reason === "goAway"
        ? "ระบบกำลังต่ออายุสายสนทนาให้อัตโนมัติโดยเก็บตะกร้าเดิมไว้ค่ะ..."
        : reason === "watchdog"
          ? "น้อง Jessy ตอบช้ากว่าปกติ กำลังเชื่อมต่อสายใหม่ให้โดยเก็บตะกร้าเดิมไว้ค่ะ..."
          : "สัญญาณเสียง AI สะดุดชั่วคราว กำลังเชื่อมต่อสายใหม่ให้โดยเก็บตะกร้าเดิมไว้ค่ะ...";
    deps.pushTranscript("SYSTEM", notice);

    void (async () => {
      try {
        const freshMeta = await fetchLiveVoiceSessionMeta(
          deps.usageTrackerRef.current?.getResumeCredentials()
        );
        if (deps.closingByUserRef.current || !deps.audioRef.current) return;
        deps.usageTrackerRef.current?.attachSession(freshMeta);
        deps.sessionMetaRef.current = freshMeta;
        deps.setSessionMeta(freshMeta);
        const prompt = buildLiveOrderResumePrompt(deps.orderStateRef.current, freshMeta.catalog);
        await openManagedJessyLiveSocket(deps, freshMeta, deps.audioRef.current, prompt, true);
      } catch (err) {
        if (deps.closingByUserRef.current) return;
        deps.stopResources();
        deps.setError(
          err instanceof Error ? err.message : "เชื่อมต่อสายใหม่ไม่สำเร็จ กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ"
        );
        deps.setStatus("ERROR");
      }
    })();
  };

  deps.triggerWatchdogRef.current = () => {
    deps.clearWatchdog();
    deps.watchdogTimerRef.current = window.setTimeout(() => {
      if (mySeq === deps.sessionSeqRef.current && !deps.isSpeakingRef.current) {
        triggerAutoRecovery("watchdog");
      }
    }, LIVE_RESPONSE_WATCHDOG_MS);
  };

  const handle = await connectJessyLiveSession({
    meta,
    audio,
    initialUserPrompt: resumePrompt,
    callbacks: {
      getOrderState: () => deps.orderStateRef.current,
      onSetupComplete: () => {
        if (mySeq !== deps.sessionSeqRef.current) return;
        deps.setupReadyRef.current = true;
        deps.lastActivityAtRef.current = Date.now();
        deps.setStatus("LISTENING");
        deps.pushTranscript(
          "SYSTEM",
          isRecovery
            ? "เชื่อมต่อสายใหม่เรียบร้อยแล้ว คุยต่อจากเดิมได้เลยค่ะ"
            : "เชื่อมต่อสายคุยสดกับน้อง Jessy แล้ว พูดหรือพิมพ์สั่งสเต๊กได้เลยค่ะ 🥩"
        );
      },
      onSpeakingChange: (playing) => {
        if (mySeq !== deps.sessionSeqRef.current) return;
        deps.isSpeakingRef.current = playing;
        deps.setStatus((cur) => (cur === "ORDERED" ? cur : playing ? "SPEAKING" : "LISTENING"));
      },
      onActivity: () => {
        deps.lastActivityAtRef.current = Date.now();
      },
      onTranscript: (speaker, text) => {
        if (mySeq !== deps.sessionSeqRef.current) return;
        deps.pushTranscript(speaker, text);
      },
      onTurnComplete: () => {
        deps.clearWatchdog();
        deps.startNewBubbleRef.current = true;
        deps.usageTrackerRef.current?.flushIncremental();
      },
      onResponseProgress: () => {
        deps.clearWatchdog();
      },
      onGoAway: () => triggerAutoRecovery("goAway"),
      onUsageMetadata: (usage) => {
        deps.usageTrackerRef.current?.recordUsageMetadata(usage);
      },
      onOutputCollapse: () => triggerAutoRecovery("collapse"),
      onStateChange: (next, quote) => {
        deps.orderStateRef.current = next;
        deps.setOrderState(next);
        deps.setQuote(quote);
      },
      onOrderCreated: (ord) => {
        deps.setCreatedOrder(ord);
        deps.setStatus("ORDERED");
        deps.pushTranscript("SYSTEM", `สร้างออเดอร์ ${ord.orderNo} เรียบร้อยแล้วค่ะ`);
      },
      onError: (msg) => {
        if (mySeq !== deps.sessionSeqRef.current) return;
        deps.stopResources();
        deps.setError(msg);
        deps.setStatus("ERROR");
      },
      onClosed: (reason) => {
        if (mySeq !== deps.sessionSeqRef.current) return;
        deps.stopResources();
        if (!deps.closingByUserRef.current && reason) {
          deps.setError(reason);
          deps.setStatus("ERROR");
          return;
        }
        deps.setStatus((cur) => (cur === "ORDERED" || cur === "ERROR" ? cur : "IDLE"));
      },
    },
  });

  if (mySeq !== deps.sessionSeqRef.current || deps.closingByUserRef.current) {
    handle.clearPendingCaptions();
    try { handle.session.close(); } catch { /* ignore */ }
    return;
  }
  deps.liveHandleRef.current = handle;
}
