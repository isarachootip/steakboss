import { MAX_LIVE_AUTO_RECOVERY_ATTEMPTS } from "@/domain/jessy-live-recovery";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { logLiveDiag } from "./jessy-live-diagnostics";
import { reconnectManagedJessyLiveSocket } from "./jessy-live-reconnect";
import {
  RECOVERY_NOTICE,
  type LiveRecoveryReason,
  type LiveSessionRunnerDeps,
  type ManagedSocketMode,
} from "./jessy-live-runner-types";

export function createManagedSocketRecovery(params: {
  deps: LiveSessionRunnerDeps;
  isCurrent: () => boolean;
  onBeforeReset: () => void;
  openSocket: (
    deps: LiveSessionRunnerDeps,
    meta: LiveVoiceSessionResponse,
    audio: LivePcmAudioController,
    mode?: ManagedSocketMode
  ) => Promise<void>;
}) {
  const { deps, isCurrent, onBeforeReset, openSocket } = params;
  let rolloverPending = false;

  const failSession = (msg: string) => {
    onBeforeReset();
    deps.stopResources();
    deps.setError(msg);
    deps.setStatus("ERROR");
  };

  const startReconnect = (silent: boolean, useResumptionHandle: boolean) => {
    onBeforeReset();
    deps.sessionSeqRef.current += 1;
    deps.forceReleasePtt();
    deps.closeSocketOnly();
    deps.setStatus("CONNECTING");
    void reconnectManagedJessyLiveSocket({
      deps, silent, useResumptionHandle, openSocket, failSession,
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

  const performSilentRollover = (socketOpenedAt: number, lastPromptTokens: number) => {
    if (rolloverPending || !isCurrent() || deps.closingByUserRef.current) return;
    rolloverPending = true;
    logLiveDiag("rollover", {
      socketAgeMs: Date.now() - socketOpenedAt, lastPromptTokens,
      hasHandle: Boolean(deps.resumptionHandleRef.current),
    });
    deps.clearWatchdog();
    startReconnect(true, true);
  };

  return { failSession, triggerAutoRecovery, performSilentRollover };
}
