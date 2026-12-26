import {
  createInitialLiveOrderState,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import {
  buildLiveOrderResumePrompt,
  buildLiveResumeContext,
  hasResumableLiveSession,
} from "@/domain/jessy-live-recovery";
import { clearLiveVoiceSnapshot } from "@/domain/jessy-live-snapshot";
import { appendTranscriptChunk, type LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import { getAllVoiceOrderableCatalog } from "@/domain/voice-menu-mask";
import { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import { fetchLiveVoiceSessionMeta } from "./jessy-live-connector";
import {
  openManagedJessyLiveSocket,
  type LiveSessionRunnerDeps,
  type ManagedSocketMode,
} from "./jessy-live-session-runner";
import { JessyLiveUsageTracker } from "./jessy-live-usage-tracker";
import type { LiveCreatedOrder } from "./jessy-live-tools";

const SPEECH_RMS_THRESHOLD = 0.014;

export interface StartJessyLiveCallParams {
  deps: LiveSessionRunnerDeps;
  createdOrder: LiveCreatedOrder | null;
  initialUserText?: string;
  fresh?: boolean;
  syncInitialMicMute: (audio: LivePcmAudioController) => void;
  setMicLevel: (level: number) => void;
  setRemainingSec: (sec: number) => void;
  setTranscript: (next: LiveTranscriptItem[]) => void;
  clearCreatedOrder: () => void;
}

export async function startOrResumeJessyLiveCall(params: StartJessyLiveCallParams): Promise<void> {
  const { deps, syncInitialMicMute, setMicLevel, setRemainingSec, setTranscript, clearCreatedOrder } = params;
  const initialClean = params.initialUserText?.trim() || undefined;
  const shouldResume =
    !params.fresh &&
    !params.createdOrder &&
    hasResumableLiveSession(deps.orderStateRef.current, deps.transcriptRef.current);

  deps.closingByUserRef.current = false;
  deps.recoveryCountRef.current = 0;
  deps.setupReadyRef.current = false;
  deps.startNewBubbleRef.current = true;
  if (!shouldResume) deps.resumptionHandleRef.current = null;
  deps.setError(null);

  if (!shouldResume) {
    clearLiveVoiceSnapshot();
    clearCreatedOrder();
    const nextTranscript = initialClean ? appendTranscriptChunk([], "USER", initialClean, true) : [];
    deps.transcriptRef.current = nextTranscript;
    setTranscript(nextTranscript);
  } else if (initialClean) {
    const nextTranscript = appendTranscriptChunk(deps.transcriptRef.current, "USER", initialClean, true);
    deps.transcriptRef.current = nextTranscript;
    setTranscript(nextTranscript);
  }

  deps.setStatus("CONNECTING");
  deps.lastActivityAtRef.current = Date.now();

  try {
    const audio = new LivePcmAudioController();
    deps.audioRef.current = audio;
    await audio.startMic((base64Pcm16, rms) => {
      setMicLevel(Math.min(1, rms * 10));
      if (rms >= SPEECH_RMS_THRESHOLD) deps.lastActivityAtRef.current = Date.now();
      if (!deps.setupReadyRef.current || !deps.liveHandleRef.current) return;
      try {
        deps.liveHandleRef.current.session.sendRealtimeInput({
          audio: { data: base64Pcm16, mimeType: "audio/pcm;rate=16000" },
        });
      } catch { /* socket closing */ }
    });
    syncInitialMicMute(audio);

    const resumeContext = shouldResume
      ? buildLiveResumeContext(
          deps.orderStateRef.current,
          getAllVoiceOrderableCatalog(deps.sessionMetaRef.current),
          deps.transcriptRef.current
        )
      : undefined;
    const meta = await fetchLiveVoiceSessionMeta({
      talkMode: deps.talkModeRef.current,
      ...(resumeContext ? { resumeContext } : {}),
    });
    if (deps.closingByUserRef.current) return;

    const tracker = new JessyLiveUsageTracker();
    tracker.attachSession(meta);
    deps.usageTrackerRef.current = tracker;
    deps.sessionMetaRef.current = meta;
    deps.setSessionMeta(meta);
    setRemainingSec(meta.maxDurationSec);

    if (shouldResume) {
      const merged: LiveVoiceOrderState = {
        ...deps.orderStateRef.current,
        customerName:
          deps.orderStateRef.current.customerName ||
          meta.customerName ||
          meta.savedAddress?.recipientName ||
          "",
        customerPhone: deps.orderStateRef.current.customerPhone || meta.customerPhone || "",
      };
      deps.orderStateRef.current = merged;
      deps.setOrderState(merged);
    } else {
      const initial = createInitialLiveOrderState({
        customerName: meta.customerName,
        customerPhone: meta.customerPhone,
        savedAddress: meta.savedAddress,
      });
      deps.orderStateRef.current = initial;
      deps.setOrderState(initial);
      deps.setQuote(null);
    }

    const mode: ManagedSocketMode = shouldResume
      ? {
          initialUserPrompt: buildLiveOrderResumePrompt(
            deps.orderStateRef.current,
            getAllVoiceOrderableCatalog(meta),
            deps.transcriptRef.current,
            initialClean
          ),
          isRecovery: true,
        }
      : initialClean
        ? { initialUserPrompt: initialClean }
        : {};

    await openManagedJessyLiveSocket(deps, meta, audio, mode);
  } catch (err) {
    deps.stopResources();
    deps.setError(err instanceof Error ? err.message : "ไม่สามารถเริ่มสายคุยเสียงได้");
    deps.setStatus("ERROR");
  }
}
