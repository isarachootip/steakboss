"use client";

import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { isVoiceCallConversing } from "@/domain/assistant-widget-policy";
import { JESSY_LIVE_MAX_DURATION_SEC, JESSY_LIVE_SILENCE_TIMEOUT_SEC } from "@/domain/jessy-live-config";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import type { LiveVoiceStatus } from "./useJessyLiveVoice";

export function useJessyLiveTimers(params: {
  status: LiveVoiceStatus;
  sessionMetaRef: MutableRefObject<LiveVoiceSessionResponse | null>;
  isSpeakingRef: MutableRefObject<boolean>;
  lastActivityAtRef: MutableRefObject<number>;
  setRemainingSec: Dispatch<SetStateAction<number>>;
  endCall: (reason?: string) => void;
}) {
  const { status, sessionMetaRef, isSpeakingRef, lastActivityAtRef, setRemainingSec, endCall } = params;
  const watchdogTimerRef = useRef<number | null>(null);
  const triggerWatchdogRef = useRef<(() => void) | null>(null);

  const clearWatchdog = useCallback(() => {
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const armResponseWatchdog = useCallback(() => {
    triggerWatchdogRef.current?.();
  }, []);

  useEffect(() => {
    if (!isVoiceCallConversing(status)) return;
    const silenceMs = (sessionMetaRef.current?.silenceTimeoutSec ?? JESSY_LIVE_SILENCE_TIMEOUT_SEC) * 1000;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          const maxMin = Math.round((sessionMetaRef.current?.maxDurationSec ?? JESSY_LIVE_MAX_DURATION_SEC) / 60);
          endCall(`หมดเวลาสนทนาสูงสุด ${maxMin} นาที ระบบวางสายอัตโนมัติเพื่อประหยัดค่าใช้งานค่ะ`);
          return 0;
        }
        return prev - 1;
      });
      if (!isSpeakingRef.current && Date.now() - lastActivityAtRef.current >= silenceMs) {
        endCall("ไม่มีเสียงสนทนาเกิน 60 วินาที ระบบวางสายอัตโนมัติค่ะ");
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, endCall, isSpeakingRef, lastActivityAtRef, sessionMetaRef, setRemainingSec]);

  return { watchdogTimerRef, triggerWatchdogRef, clearWatchdog, armResponseWatchdog };
}
