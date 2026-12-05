"use client";

import { useCallback, useRef, useState, type MutableRefObject } from "react";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { ConnectedJessyLiveHandle } from "./jessy-live-connector";

export type LiveTalkMode = "AUTO" | "PTT";

interface UseJessyLiveAudioControlsParams {
  audioRef: MutableRefObject<LivePcmAudioController | null>;
  liveHandleRef: MutableRefObject<ConnectedJessyLiveHandle | null>;
  setupReadyRef: MutableRefObject<boolean>;
  isSpeakingRef: MutableRefObject<boolean>;
  lastActivityAtRef: MutableRefObject<number>;
  setMicLevel: (level: number) => void;
  onUserTurnSubmitted?: () => void;
  onLocalUserText?: (text: string) => void;
}

export function useJessyLiveAudioControls(params: UseJessyLiveAudioControlsParams) {
  const {
    audioRef, liveHandleRef, setupReadyRef, isSpeakingRef, lastActivityAtRef, setMicLevel,
    onUserTurnSubmitted, onLocalUserText,
  } = params;

  const [talkMode, setTalkModeState] = useState<LiveTalkMode>("PTT");
  const [isPttHolding, setIsPttHolding] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const talkModeRef = useRef<LiveTalkMode>("PTT");
  const isPttHoldingRef = useRef(false);

  const sendAudioEndSignal = useCallback(() => {
    if (!setupReadyRef.current || !liveHandleRef.current) return;
    try {
      liveHandleRef.current.session.sendRealtimeInput({ audioStreamEnd: true });
      lastActivityAtRef.current = Date.now();
      onUserTurnSubmitted?.();
    } catch { /* socket closing */ }
  }, [lastActivityAtRef, liveHandleRef, onUserTurnSubmitted, setupReadyRef]);

  const resetAudioControls = useCallback(() => {
    setMicLevel(0);
    setIsMuted(false);
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
  }, [setMicLevel]);

  const syncInitialMicMute = useCallback((audio: LivePcmAudioController) => {
    if (talkModeRef.current === "PTT") {
      audio.setMuted(true);
      setIsMuted(true);
    }
  }, []);

  const setTalkMode = useCallback((mode: LiveTalkMode) => {
    talkModeRef.current = mode;
    setTalkModeState(mode);
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
    if (!audioRef.current) return;
    const muted = mode === "PTT";
    audioRef.current.setMuted(muted);
    setIsMuted(muted);
    if (muted) {
      setMicLevel(0);
      sendAudioEndSignal();
    }
  }, [audioRef, sendAudioEndSignal, setMicLevel]);

  const startPttHold = useCallback(() => {
    if (talkModeRef.current !== "PTT" || !audioRef.current || isPttHoldingRef.current) return;
    isPttHoldingRef.current = true;
    liveHandleRef.current?.clearPendingCaptions();
    audioRef.current.interruptPlayback((playing) => { isSpeakingRef.current = playing; });
    audioRef.current.setMuted(false);
    setIsMuted(false);
    setIsPttHolding(true);
    lastActivityAtRef.current = Date.now();
  }, [audioRef, isSpeakingRef, lastActivityAtRef, liveHandleRef]);

  const endPttHold = useCallback(() => {
    if (talkModeRef.current !== "PTT" || !audioRef.current || !isPttHoldingRef.current) return;
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
    audioRef.current.setMuted(true);
    setIsMuted(true);
    setMicLevel(0);
    sendAudioEndSignal();
  }, [audioRef, sendAudioEndSignal, setMicLevel]);

  const finishSpeaking = useCallback(() => {
    sendAudioEndSignal();
  }, [sendAudioEndSignal]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      if (next) {
        setMicLevel(0);
        sendAudioEndSignal();
      }
      return next;
    });
  }, [audioRef, sendAudioEndSignal, setMicLevel]);

  const sendTextTurn = useCallback((rawText: string): boolean => {
    const clean = rawText.trim();
    if (!clean || !setupReadyRef.current || !liveHandleRef.current) return false;
    liveHandleRef.current.clearPendingCaptions();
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
    talkMode, isPttHolding, isMuted,
    resetAudioControls, syncInitialMicMute,
    setTalkMode, startPttHold, endPttHold, finishSpeaking, toggleMute, sendTextTurn,
  };
}
