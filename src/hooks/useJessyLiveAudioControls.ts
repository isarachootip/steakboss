"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveTalkMode } from "@/schemas/live-voice.schema";
import type { ConnectedJessyLiveHandle } from "./jessy-live-connector";
import { createPttTailController } from "./jessy-live-ptt-tail";

export type { LiveTalkMode };

interface UseJessyLiveAudioControlsParams {
  audioRef: MutableRefObject<LivePcmAudioController | null>;
  liveHandleRef: MutableRefObject<ConnectedJessyLiveHandle | null>;
  setupReadyRef: MutableRefObject<boolean>;
  isSpeakingRef: MutableRefObject<boolean>;
  lastActivityAtRef: MutableRefObject<number>;
  setMicLevel: (level: number) => void;
  onUserTurnSubmitted?: () => void;
  onLocalUserText?: (text: string) => void;
  onTalkModeSwitchActive?: (nextMode: LiveTalkMode) => void;
}

export function useJessyLiveAudioControls(params: UseJessyLiveAudioControlsParams) {
  const {
    audioRef, liveHandleRef, setupReadyRef, isSpeakingRef, lastActivityAtRef, setMicLevel,
    onUserTurnSubmitted, onLocalUserText, onTalkModeSwitchActive,
  } = params;

  const [talkMode, setTalkModeState] = useState<LiveTalkMode>("PTT");
  const [isPttHolding, setIsPttHolding] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const talkModeRef = useRef<LiveTalkMode>("PTT");
  const isPttHoldingRef = useRef(false);
  const pttTailRef = useRef(createPttTailController());

  useEffect(() => () => pttTailRef.current.cancel(), []);

  const sendAutoAudioEndSignal = useCallback((armWatchdog: boolean) => {
    if (!setupReadyRef.current || !liveHandleRef.current) return;
    try {
      liveHandleRef.current.session.sendRealtimeInput({ audioStreamEnd: true });
      lastActivityAtRef.current = Date.now();
      if (armWatchdog) onUserTurnSubmitted?.();
    } catch { /* socket closing */ }
  }, [lastActivityAtRef, liveHandleRef, onUserTurnSubmitted, setupReadyRef]);

  const resetAudioControls = useCallback(() => {
    pttTailRef.current.cancel();
    setMicLevel(0);
    setIsMuted(false);
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
  }, [setMicLevel]);

  const forceReleasePtt = useCallback(() => {
    pttTailRef.current.cancel();
    if (isPttHoldingRef.current) {
      isPttHoldingRef.current = false;
      setIsPttHolding(false);
    }
    if (talkModeRef.current === "PTT" && audioRef.current) {
      audioRef.current.setMuted(true);
      setIsMuted(true);
      setMicLevel(0);
    }
  }, [audioRef, setMicLevel]);

  const syncInitialMicMute = useCallback((audio: LivePcmAudioController) => {
    if (talkModeRef.current === "PTT") {
      audio.setMuted(true);
      setIsMuted(true);
    }
  }, []);

  const setTalkMode = useCallback((mode: LiveTalkMode) => {
    if (talkModeRef.current === mode) return;
    pttTailRef.current.cancel();
    talkModeRef.current = mode;
    setTalkModeState(mode);
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
    if (!audioRef.current) return;
    const muted = mode === "PTT";
    audioRef.current.setMuted(muted);
    setIsMuted(muted);
    if (muted) setMicLevel(0);
    if (liveHandleRef.current) {
      onTalkModeSwitchActive?.(mode);
    }
  }, [audioRef, liveHandleRef, onTalkModeSwitchActive, setMicLevel]);

  const startPttHold = useCallback(() => {
    if (
      talkModeRef.current !== "PTT" ||
      !audioRef.current ||
      !setupReadyRef.current ||
      !liveHandleRef.current ||
      isPttHoldingRef.current
    ) {
      return;
    }
    const continuingTail = pttTailRef.current.hasPending();
    pttTailRef.current.cancel();
    isPttHoldingRef.current = true;
    liveHandleRef.current.flushPendingCaptions();
    audioRef.current.interruptPlayback((playing) => { isSpeakingRef.current = playing; });
    if (!continuingTail) {
      try {
        liveHandleRef.current.session.sendRealtimeInput({ activityStart: {} });
      } catch { /* socket closing */ }
    }
    audioRef.current.setMuted(false);
    setIsMuted(false);
    setIsPttHolding(true);
    lastActivityAtRef.current = Date.now();
  }, [audioRef, isSpeakingRef, lastActivityAtRef, liveHandleRef, setupReadyRef]);

  const endPttHold = useCallback(() => {
    if (talkModeRef.current !== "PTT" || !audioRef.current || !isPttHoldingRef.current) return;
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
    pttTailRef.current.scheduleRelease(() => {
      if (talkModeRef.current !== "PTT" || isPttHoldingRef.current) return;
      audioRef.current?.setMuted(true);
      setIsMuted(true);
      setMicLevel(0);
      if (!setupReadyRef.current || !liveHandleRef.current) return;
      try {
        liveHandleRef.current.session.sendRealtimeInput({ activityEnd: {} });
        lastActivityAtRef.current = Date.now();
        onUserTurnSubmitted?.();
      } catch { /* socket closing */ }
    });
  }, [audioRef, lastActivityAtRef, liveHandleRef, onUserTurnSubmitted, setMicLevel, setupReadyRef]);

  const finishSpeaking = useCallback(() => {
    if (talkModeRef.current === "AUTO") sendAutoAudioEndSignal(true);
  }, [sendAutoAudioEndSignal]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      if (next) {
        setMicLevel(0);
        if (talkModeRef.current === "AUTO") sendAutoAudioEndSignal(false);
      }
      return next;
    });
  }, [audioRef, sendAutoAudioEndSignal, setMicLevel]);

  const sendTextTurn = useCallback((rawText: string): boolean => {
    const clean = rawText.trim();
    if (!clean || !setupReadyRef.current || !liveHandleRef.current) return false;
    liveHandleRef.current.flushPendingCaptions();
    audioRef.current?.interruptPlayback((playing) => { isSpeakingRef.current = playing; });
    try {
      liveHandleRef.current.session.sendClientContent({
        turns: [{ role: "user", parts: [{ text: clean }] }],
        turnComplete: true,
      });
      lastActivityAtRef.current = Date.now();
      onLocalUserText?.(clean);
      onUserTurnSubmitted?.();
      return true;
    } catch {
      return false;
    }
  }, [audioRef, isSpeakingRef, lastActivityAtRef, liveHandleRef, onLocalUserText, onUserTurnSubmitted, setupReadyRef]);

  return {
    talkMode, talkModeRef, isPttHolding, isMuted,
    resetAudioControls, forceReleasePtt, syncInitialMicMute,
    setTalkMode, startPttHold, endPttHold, finishSpeaking, toggleMute, sendTextTurn,
  };
}
