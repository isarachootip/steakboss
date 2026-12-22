"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createInitialLiveOrderState, JESSY_LIVE_MAX_DURATION_SEC, type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import { hasResumableLiveSession } from "@/domain/jessy-live-recovery";
import { clearLiveVoiceSnapshot } from "@/domain/jessy-live-snapshot";
import { appendTranscriptChunk, type LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { startOrResumeJessyLiveCall } from "./jessy-live-call-starter";
import type { ConnectedJessyLiveHandle } from "./jessy-live-connector";
import type { JessyLiveUsageTracker } from "./jessy-live-usage-tracker";
import type { LiveCreatedOrder, LiveQuoteSnapshot } from "./jessy-live-tools";
import { useJessyLiveAudioControls, type LiveTalkMode } from "./useJessyLiveAudioControls";
import { useJessyLiveOrderActions } from "./useJessyLiveOrderActions";
import { useJessyLiveSnapshotSync } from "./useJessyLiveSnapshotSync";
import { useJessyLiveTimers } from "./useJessyLiveTimers";

export type { LiveTalkMode, LiveTranscriptItem };
export type LiveVoiceStatus =
  | "IDLE" | "CONNECTING" | "LISTENING" | "SPEAKING" | "SUBMITTING" | "ORDERED" | "ERROR";

const EMPTY_ORDER_INIT = { customerName: null, customerPhone: null, savedAddress: null };

export function useJessyLiveVoice() {
  const [status, setStatus] = useState<LiveVoiceStatus>("IDLE");
  const [sessionMeta, setSessionMeta] = useState<LiveVoiceSessionResponse | null>(null);
  const [orderState, setOrderState] = useState<LiveVoiceOrderState>(() =>
    createInitialLiveOrderState(EMPTY_ORDER_INIT)
  );
  const [quote, setQuote] = useState<LiveQuoteSnapshot | null>(null);
  const [transcript, setTranscript] = useState<LiveTranscriptItem[]>([]);
  const [remainingSec, setRemainingSec] = useState(JESSY_LIVE_MAX_DURATION_SEC);
  const [micLevel, setMicLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<LiveCreatedOrder | null>(null);

  const liveHandleRef = useRef<ConnectedJessyLiveHandle | null>(null);
  const audioRef = useRef<LivePcmAudioController | null>(null);
  const orderStateRef = useRef<LiveVoiceOrderState>(orderState);
  const sessionMetaRef = useRef<LiveVoiceSessionResponse | null>(null);
  const transcriptRef = useRef<LiveTranscriptItem[]>([]);
  const createdOrderRef = useRef<LiveCreatedOrder | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const isSpeakingRef = useRef(false);
  const setupReadyRef = useRef(false);
  const closingByUserRef = useRef(false);
  const startNewBubbleRef = useRef(true);
  const sessionSeqRef = useRef(0);
  const recoveryCountRef = useRef(0);
  const usageTrackerRef = useRef<JessyLiveUsageTracker | null>(null);
  const resumptionHandleRef = useRef<string | null>(null);
  const manualRefreshRef = useRef<(() => void) | null>(null);
  const switchTalkModeRef = useRef<((nextMode: LiveTalkMode) => void) | null>(null);
  const clearWatchdogRef = useRef<() => void>(() => {});
  const armWatchdogRef = useRef<() => void>(() => {});
  const onUserTurnSubmitted = useCallback(() => armWatchdogRef.current(), []);
  const onTalkModeSwitchActive = useCallback((mode: LiveTalkMode) => switchTalkModeRef.current?.(mode), []);
  createdOrderRef.current = createdOrder;

  useJessyLiveSnapshotSync({
    orderState, quote, transcript, createdOrder,
    orderStateRef, transcriptRef, setOrderState, setQuote, setTranscript,
  });

  const updateTranscript = useCallback(
    (speaker: LiveTranscriptItem["speaker"], raw: string, forceNew: boolean) => {
      setTranscript((prev) => {
        const next = appendTranscriptChunk(prev, speaker, raw, forceNew);
        transcriptRef.current = next;
        return next;
      });
    },
    []
  );

  const pushTranscript = useCallback(
    (speaker: LiveTranscriptItem["speaker"], raw: string) => {
      const startNew = speaker === "SYSTEM" || startNewBubbleRef.current;
      if (speaker !== "SYSTEM") startNewBubbleRef.current = false;
      updateTranscript(speaker, raw, startNew);
    },
    [updateTranscript]
  );

  const pushLocalUserText = useCallback(
    (text: string) => {
      startNewBubbleRef.current = true;
      updateTranscript("USER", text, true);
      startNewBubbleRef.current = true;
    },
    [updateTranscript]
  );

  const {
    talkMode, talkModeRef, isPttHolding, isMuted, resetAudioControls, forceReleasePtt, syncInitialMicMute,
    setTalkMode, startPttHold, endPttHold, finishSpeaking, toggleMute, sendTextTurn,
  } = useJessyLiveAudioControls({
    audioRef, liveHandleRef, setupReadyRef, isSpeakingRef, lastActivityAtRef, setMicLevel,
    onUserTurnSubmitted, onLocalUserText: pushLocalUserText, onTalkModeSwitchActive,
  });

  const closeSocketOnly = useCallback(() => {
    clearWatchdogRef.current();
    setupReadyRef.current = false;
    isSpeakingRef.current = false;
    startNewBubbleRef.current = true;
    liveHandleRef.current?.clearPendingTimers();
    try { liveHandleRef.current?.session.close(); } catch { /* already closed */ }
    liveHandleRef.current = null;
  }, []);

  const stopResources = useCallback(() => {
    sessionSeqRef.current += 1;
    usageTrackerRef.current?.flushFinal();
    usageTrackerRef.current = null;
    closeSocketOnly();
    audioRef.current?.stopAll();
    audioRef.current = null;
    resetAudioControls();
  }, [closeSocketOnly, resetAudioControls]);

  const endCall = useCallback((reason?: string) => {
    closingByUserRef.current = true;
    stopResources();
    if (reason) pushTranscript("SYSTEM", reason);
    setStatus((prev) => (prev === "ORDERED" ? "ORDERED" : "IDLE"));
  }, [pushTranscript, stopResources]);

  const resetSession = useCallback(() => {
    closingByUserRef.current = true;
    resumptionHandleRef.current = null;
    stopResources();
    clearLiveVoiceSnapshot();
    const blank = createInitialLiveOrderState(EMPTY_ORDER_INIT);
    orderStateRef.current = blank;
    transcriptRef.current = [];
    setOrderState(blank);
    setQuote(null);
    setTranscript([]);
    setCreatedOrder(null);
    setError(null);
    setStatus("IDLE");
  }, [stopResources]);

  const { watchdogTimerRef, triggerWatchdogRef, clearWatchdog, armResponseWatchdog } =
    useJessyLiveTimers({ status, sessionMetaRef, isSpeakingRef, lastActivityAtRef, setRemainingSec, endCall });
  clearWatchdogRef.current = clearWatchdog;
  armWatchdogRef.current = armResponseWatchdog;

  useEffect(() => () => stopResources(), [stopResources]);

  const startCall = useCallback(
    async (initialUserText?: string, options?: { fresh?: boolean }) => {
      await startOrResumeJessyLiveCall({
        deps: {
          liveHandleRef, audioRef, orderStateRef, sessionMetaRef, transcriptRef, usageTrackerRef,
          resumptionHandleRef, talkModeRef, lastActivityAtRef, isSpeakingRef, setupReadyRef,
          closingByUserRef, startNewBubbleRef, sessionSeqRef, recoveryCountRef, watchdogTimerRef,
          triggerWatchdogRef, manualRefreshRef, switchTalkModeRef, forceReleasePtt,
          clearWatchdog, closeSocketOnly, stopResources,
          pushTranscript, setStatus, setSessionMeta, setOrderState, setQuote, setCreatedOrder, setError,
        },
        createdOrder: createdOrderRef.current,
        initialUserText,
        fresh: options?.fresh,
        syncInitialMicMute, setMicLevel, setRemainingSec, setTranscript,
        clearCreatedOrder: () => setCreatedOrder(null),
      });
    },
    [clearWatchdog, closeSocketOnly, forceReleasePtt, pushTranscript, stopResources, syncInitialMicMute, talkModeRef, triggerWatchdogRef, watchdogTimerRef]
  );

  const sendTextMessage = useCallback(async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || sendTextTurn(clean)) return;
    if (status === "IDLE" || status === "ERROR" || status === "ORDERED") await startCall(clean);
  }, [sendTextTurn, startCall, status]);

  const { applySavedAddressManual, submitOrderManual } = useJessyLiveOrderActions({
    sessionMetaRef, orderStateRef, setOrderState, setQuote, setCreatedOrder, setStatus, setError, pushTranscript, endCall,
  });

  const refreshSession = useCallback(() => manualRefreshRef.current?.(), []);
  const hasResumableSession = !createdOrder && hasResumableLiveSession(orderState, transcript);

  return {
    status, talkMode, isPttHolding, sessionMeta, orderState, quote, transcript,
    remainingSec, micLevel, isMuted, error, createdOrder, hasResumableSession,
    startCall, endCall, resetSession, toggleMute, setTalkMode, startPttHold, endPttHold,
    finishSpeaking, sendTextMessage, refreshSession, applySavedAddressManual, submitOrderManual,
  };
}
