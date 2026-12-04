"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyLiveDeliveryDetails,
  createInitialLiveOrderState,
  JESSY_LIVE_MAX_DURATION_SEC,
  JESSY_LIVE_SILENCE_TIMEOUT_SEC,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import { appendTranscriptChunk, type LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import { fetchLiveVoiceSessionMeta, type ConnectedJessyLiveHandle } from "./jessy-live-connector";
import { openManagedJessyLiveSocket } from "./jessy-live-session-runner";
import { JessyLiveUsageTracker } from "./jessy-live-usage-tracker";
import { fetchLiveOrderQuote, submitLiveVoiceOrder, type LiveCreatedOrder, type LiveQuoteSnapshot } from "./jessy-live-tools";
import { useJessyLiveAudioControls, type LiveTalkMode } from "./useJessyLiveAudioControls";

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
  const lastActivityAtRef = useRef<number>(Date.now());
  const isSpeakingRef = useRef(false);
  const setupReadyRef = useRef(false);
  const closingByUserRef = useRef(false);
  const startNewBubbleRef = useRef(true);
  const sessionSeqRef = useRef(0);
  const recoveryCountRef = useRef(0);
  const usageTrackerRef = useRef<JessyLiveUsageTracker | null>(null);

  const {
    talkMode, isPttHolding, isMuted,
    resetAudioControls, syncInitialMicMute,
    setTalkMode, startPttHold, endPttHold, finishSpeaking, toggleMute,
  } = useJessyLiveAudioControls({
    audioRef, liveHandleRef, setupReadyRef, isSpeakingRef, lastActivityAtRef, setMicLevel,
  });

  const pushTranscript = useCallback((speaker: LiveTranscriptItem["speaker"], raw: string) => {
    const startNew = speaker === "SYSTEM" || startNewBubbleRef.current;
    if (speaker !== "SYSTEM") startNewBubbleRef.current = false;
    setTranscript((prev) => appendTranscriptChunk(prev, speaker, raw, startNew));
  }, []);

  const closeSocketOnly = useCallback(() => {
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

  useEffect(() => () => stopResources(), [stopResources]);

  useEffect(() => {
    if (status !== "LISTENING" && status !== "SPEAKING") return;
    const silenceMs = (sessionMetaRef.current?.silenceTimeoutSec ?? JESSY_LIVE_SILENCE_TIMEOUT_SEC) * 1000;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          endCall("หมดเวลาสนทนาสูงสุด 5 นาที ระบบวางสายอัตโนมัติเพื่อประหยัดค่าใช้งานค่ะ");
          return 0;
        }
        return prev - 1;
      });
      if (!isSpeakingRef.current && Date.now() - lastActivityAtRef.current >= silenceMs) {
        endCall("ไม่มีเสียงสนทนาเกิน 60 วินาที ระบบวางสายอัตโนมัติค่ะ");
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, endCall]);

  const startCall = useCallback(async () => {
    closingByUserRef.current = false;
    recoveryCountRef.current = 0;
    setupReadyRef.current = false;
    startNewBubbleRef.current = true;
    setError(null);
    setCreatedOrder(null);
    setTranscript([]);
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
        customerName: meta.customerName,
        customerPhone: meta.customerPhone,
        savedAddress: meta.savedAddress,
      });
      orderStateRef.current = initial;
      setOrderState(initial);
      setQuote(null);

      await openManagedJessyLiveSocket(
        {
          liveHandleRef, audioRef, orderStateRef, sessionMetaRef, usageTrackerRef,
          lastActivityAtRef, isSpeakingRef, setupReadyRef, closingByUserRef,
          startNewBubbleRef, sessionSeqRef, recoveryCountRef,
          closeSocketOnly, stopResources, pushTranscript,
          setStatus, setSessionMeta, setOrderState, setQuote, setCreatedOrder, setError,
        },
        meta,
        audio
      );
    } catch (err) {
      stopResources();
      setError(err instanceof Error ? err.message : "ไม่สามารถเริ่มสายคุยเสียงได้");
      setStatus("ERROR");
    }
  }, [closeSocketOnly, pushTranscript, stopResources, syncInitialMicMute]);

  const applySavedAddressManual = useCallback(async () => {
    const meta = sessionMetaRef.current;
    if (!meta?.savedAddress) return;
    const next = applyLiveDeliveryDetails(orderStateRef.current, { useSavedAddress: true }, meta.savedAddress);
    orderStateRef.current = next;
    setOrderState(next);
    setQuote(await fetchLiveOrderQuote(next));
  }, []);

  const submitOrderManual = useCallback(async () => {
    const meta = sessionMetaRef.current;
    if (!meta) return;
    setStatus("SUBMITTING");
    const res = await submitLiveVoiceOrder({ state: orderStateRef.current, channel: meta.channel });
    if (!res.ok) { setError(res.error); setStatus("LISTENING"); return; }
    setCreatedOrder(res.order);
    setStatus("ORDERED");
    endCall(`ยืนยันเปิดออเดอร์ ${res.order.orderNo} เรียบร้อยแล้วค่ะ`);
  }, [endCall]);

  return {
    status, talkMode, isPttHolding, sessionMeta, orderState, quote, transcript,
    remainingSec, micLevel, isMuted, error, createdOrder,
    startCall, endCall, toggleMute, setTalkMode, startPttHold, endPttHold,
    finishSpeaking, applySavedAddressManual, submitOrderManual,
  };
}
