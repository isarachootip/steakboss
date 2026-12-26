import {
  buildLiveOrderResumePrompt,
  buildLiveResumeContext,
} from "@/domain/jessy-live-recovery";
import { getAllVoiceOrderableCatalog } from "@/domain/voice-menu-mask";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { fetchLiveVoiceSessionMeta } from "./jessy-live-connector";
import { logLiveDiag } from "./jessy-live-diagnostics";
import type { LiveSessionRunnerDeps, ManagedSocketMode } from "./jessy-live-runner-types";

export type OpenManagedSocketFn = (
  deps: LiveSessionRunnerDeps,
  meta: LiveVoiceSessionResponse,
  audio: LivePcmAudioController,
  mode?: ManagedSocketMode
) => Promise<void>;

export async function reconnectManagedJessyLiveSocket(params: {
  deps: LiveSessionRunnerDeps;
  silent: boolean;
  useResumptionHandle: boolean;
  openSocket: OpenManagedSocketFn;
  failSession: (msg: string) => void;
}): Promise<void> {
  const { deps, silent, useResumptionHandle, openSocket, failSession } = params;
  const resumeContext = buildLiveResumeContext(
    deps.orderStateRef.current,
    getAllVoiceOrderableCatalog(deps.sessionMetaRef.current),
    deps.transcriptRef.current
  );

  const attemptConnect = async (handle?: string): Promise<void> => {
    const freshMeta = await fetchLiveVoiceSessionMeta({
      talkMode: deps.talkModeRef.current,
      resume: deps.usageTrackerRef.current?.getResumeCredentials(),
      resumeContext,
      sessionResumptionHandle: handle,
    });
    if (deps.closingByUserRef.current || !deps.audioRef.current) return;
    deps.usageTrackerRef.current?.attachSession(freshMeta);
    deps.sessionMetaRef.current = freshMeta;
    deps.setSessionMeta(freshMeta);

    const nextMode: ManagedSocketMode =
      silent || handle
        ? {
            suppressInitialGreeting: true,
            sessionResumptionHandle: handle,
            isRecovery: !silent,
          }
        : {
            initialUserPrompt: buildLiveOrderResumePrompt(
              deps.orderStateRef.current,
              getAllVoiceOrderableCatalog(freshMeta),
              deps.transcriptRef.current
            ),
            isRecovery: true,
          };
    await openSocket(deps, freshMeta, deps.audioRef.current, nextMode);
  };

  const handleToTry = useResumptionHandle ? deps.resumptionHandleRef.current ?? undefined : undefined;
  if (!useResumptionHandle) {
    deps.resumptionHandleRef.current = null;
  }

  try {
    await attemptConnect(handleToTry);
  } catch (err) {
    if (handleToTry && !deps.closingByUserRef.current && deps.audioRef.current) {
      logLiveDiag("recovery", {
        reason: "resumption_handle_fallback",
        detail: err instanceof Error ? err.message : "unknown",
      });
      deps.resumptionHandleRef.current = null;
      try {
        await attemptConnect(undefined);
        return;
      } catch (fallbackErr) {
        if (!deps.closingByUserRef.current) {
          failSession(
            fallbackErr instanceof Error
              ? fallbackErr.message
              : "เชื่อมต่อสายใหม่ไม่สำเร็จ กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ"
          );
        }
        return;
      }
    }
    if (!deps.closingByUserRef.current) {
      failSession(
        err instanceof Error
          ? err.message
          : "เชื่อมต่อสายใหม่ไม่สำเร็จ กรุณากดเริ่มคุยใหม่อีกครั้งค่ะ"
      );
    }
  }
}
