"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createInitialLiveOrderState, JESSY_LIVE_MAX_DURATION_SEC, type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import { appendTranscriptChunk, type LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { fetchLiveVoiceSessionMeta, type ConnectedJessyLiveHandle } from "./jessy-live-connector";
import { openManagedJessyLiveSocket } from "./jessy-live-session-runner";
import { JessyLiveUsageTracker } from "./jessy-live-usage-tracker";
import type { LiveCreatedOrder, LiveQuoteSnapshot } from "./jessy-live-tools";
import { useJessyLiveAudioControls, type LiveTalkMode } from "./useJessyLiveAudioControls";
import { useJessyLiveOrderActions } from "./useJessyLiveOrderActions";
import { useJessyLiveTimers } from "./useJessyLiveTimers";

export type { LiveTalkMode, LiveTranscriptItem };
export type LiveVoiceStatus =
  | "IDLE" | "CONNECTING" | "LISTENING" | "SPEAKING" | "SUBMITTING" | "ORDERED" | "ERROR";

const SPEECH_RMS_THRESHOLD = 0.014;

export function useJessyLiveVoice() {
  const [status, setStatus] = useState<LiveVoiceStatus>("IDLE");
  const [sessionMeta, setSessionMeta] = useState<LiveVoiceSessionResponse | null>(null);
  const [orderState, setOrderState] = useState<LiveVoiceOrderState>(() =>
    createInitialLiveOrderState({ customerName: null, customerPhone: null, savedAddress: null })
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
  const lastActivityAtRef = useRef<number>(Date.now());
  const isSpeakingRef = useRef(false);
  const setupReadyRef = useRef(false);
  const closingByUserRef = useRef(false);
  const startNewBubbleRef = useRef(true);
  const sessionSeqRef = useRef(0);
  const recoveryCountRef = useRef(0);
  const usageTrackerRef = useRef<JessyLiveUsageTracker | null>(null);
  const manualRefreshRef = useRef<(() => void) | null>(null);
  const clearWatchdogRef = useRef<() => void>(() => {});
  const armWatchdogRef = useRef<() => void>(() => {});
  const onUserTurnSubmitted = useCallback(() => armWatchdogRef.current(), []);

  const updateTranscript = useCallback((speaker: LiveTranscriptItem["speaker"], raw: string, forceNew: boolean) => {
    setTranscript((prev) => {
      const next = appendTranscriptChunk(prev, speaker, raw, forceNew);
      transcriptRef.current = next;
      return next;
    });
  }, []);

  const pushTranscript = useCallback((speaker: LiveTranscriptItem["speaker"], raw: string) => {
    const startNew = speaker === "SYSTEM" || startNewBubbleRef.current;
    if (speaker !== "SYSTEM") startNewBubbleRef.current = false;
    updateTranscript(speaker, raw, startNew);
  }, [updateTranscript]);

  const pushLocalUserText = useCallback((text: string) => {
    startNewBubbleRef.current = true;
    updateTranscript("USER", text, true);
    startNewBubbleRef.current = true;
  }, [updateTranscript]);

  const {
    talkMode, isPttHolding, isMuted,
    resetAudioControls, syncInitialMicMute,
    setTalkMode, startPttHold, endPttHold, finishSpeaking, toggleMute, sendTextTurn,
  } = useJessyLiveAudioControls({
    audioRef, liveHandleRef, setupReadyRef, isSpeakingRef, lastActivityAtRef, setMicLevel,
    onUserTurnSubmitted,
    onLocalUserText: pushLocalUserText,
  });

  const closeSocketOnly = useCallback(() => {
    clearWatchdogRef.current();
    setupReadyRef.current = false;
    isSpeakingRef.current = false;
    startNewBubbleRef.current = true;
    liveHandleRef.current?.clearPendingCaptions();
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

  const { watchdogTimerRef, triggerWatchdogRef, clearWatchdog, armResponseWatchdog } =
    useJessyLiveTimers({
      status, sessionMetaRef, isSpeakingRef, lastActivityAtRef, setRemainingSec, endCall,
    });
  clearWatchdogRef.current = clearWatchdog;
  armWatchdogRef.current = armResponseWatchdog;

  useEffect(() => () => stopResources(), [stopResources]);

  const startCall = useCallback(async (initialUserText?: string) => {
    const initialClean = initialUserText?.trim() || undefined;
    closingByUserRef.current = false;
    recoveryCountRef.current = 0;
    setupReadyRef.current = false;
    startNewBubbleRef.current = true;
    setError(null);
    setCreatedOrder(null);
    const initialTranscript = initialClean ? appendTranscriptChunk([], "USER", initialClean, true) : [];
    transcriptRef.current = initialTranscript;
    setTranscript(initialTranscript);
    setStatus("CONNECTING");
    lastActivityAtRef.current = Date.now();

    try {
      const audio = new LivePcmAudioController();
      audioRef.current = audio;
      await audio.startMic((base64Pcm16, rms) => {
        setMicLevel(Math.min(1, rms * 10));
        if (rms >= SPEECH_RMS_THRESHOLD) lastActivityAtRef.current = Date.now();
        if (!setupReadyRef.current || !liveHandleRef.current) return;
        try {
          liveHandleRef.current.session.sendRealtimeInput({
            audio: { data: base64Pcm16, mimeType: "audio/pcm;rate=16000" },
          });
        } catch { /* socket closing */ }
      });
      syncInitialMicMute(audio);

      const meta = await fetchLiveVoiceSessionMeta();
      if (closingByUserRef.current) return;
      const tracker = new JessyLiveUsageTracker();
      tracker.attachSession(meta);
      usageTrackerRef.current = tracker;
      sessionMetaRef.current = meta;
      setSessionMeta(meta);
      setRemainingSec(meta.maxDurationSec);
      const initial = createInitialLiveOrderState({
        customerName: meta.customerName, customerPhone: meta.customerPhone, savedAddress: meta.savedAddress,
      });
      orderStateRef.current = initial;
      setOrderState(initial);
      setQuote(null);
      await openManagedJessyLiveSocket(
        {
          liveHandleRef, audioRef, orderStateRef, sessionMetaRef, transcriptRef, usageTrackerRef,
          lastActivityAtRef, isSpeakingRef, setupReadyRef, closingByUserRef,
          startNewBubbleRef, sessionSeqRef, recoveryCountRef, watchdogTimerRef,
          triggerWatchdogRef, manualRefreshRef, clearWatchdog, closeSocketOnly, stopResources,
          pushTranscript, setStatus, setSessionMeta, setOrderState, setQuote, setCreatedOrder, setError,
        },
        meta, audio, initialClean ? { initialUserPrompt: initialClean } : {}
      );
    } catch (err) {
      stopResources();
      setError(err instanceof Error ? err.message : "ไม่สามารถเริ่มสายคุยเสียงได้");
      setStatus("ERROR");
    }
  }, [clearWatchdog, closeSocketOnly, pushTranscript, stopResources, syncInitialMicMute]);

  const sendTextMessage = useCallback(async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || sendTextTurn(clean)) return;
    if (status === "IDLE" || status === "ERROR" || status === "ORDERED") await startCall(clean);
  }, [sendTextTurn, startCall, status]);

  const { applySavedAddressManual, submitOrderManual } = useJessyLiveOrderActions({
    sessionMetaRef, orderStateRef, setOrderState, setQuote,
    setCreatedOrder, setStatus, setError, endCall,
  });

  const refreshSession = useCallback(() => manualRefreshRef.current?.(), []);

  return {
    status, talkMode, isPttHolding, sessionMeta, orderState, quote, transcript,
    remainingSec, micLevel, isMuted, error, createdOrder,
    startCall, endCall, toggleMute, setTalkMode, startPttHold, endPttHold,
    finishSpeaking, sendTextMessage, refreshSession, applySavedAddressManual, submitOrderManual,
  };
}
