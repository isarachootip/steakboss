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
import {
  connectJessyLiveSession,
  fetchLiveVoiceSessionMeta,
  type ConnectedJessyLiveHandle,
} from "./jessy-live-connector";
import {
  fetchLiveOrderQuote,
  submitLiveVoiceOrder,
  type LiveCreatedOrder,
  type LiveQuoteSnapshot,
} from "./jessy-live-tools";

export type { LiveTranscriptItem };
export type LiveTalkMode = "AUTO" | "PTT";
export type LiveVoiceStatus =
  | "IDLE" | "CONNECTING" | "LISTENING" | "SPEAKING" | "SUBMITTING" | "ORDERED" | "ERROR";

const SPEECH_RMS_THRESHOLD = 0.014;

export function useJessyLiveVoice() {
  const [status, setStatus] = useState<LiveVoiceStatus>("IDLE");
  const [talkMode, setTalkModeState] = useState<LiveTalkMode>("PTT");
  const [isPttHolding, setIsPttHolding] = useState(false);
  const [sessionMeta, setSessionMeta] = useState<LiveVoiceSessionResponse | null>(null);
  const [orderState, setOrderState] = useState<LiveVoiceOrderState>(() =>
    createInitialLiveOrderState({ customerName: null, customerPhone: null, savedAddress: null })
  );
  const [quote, setQuote] = useState<LiveQuoteSnapshot | null>(null);
  const [transcript, setTranscript] = useState<LiveTranscriptItem[]>([]);
  const [remainingSec, setRemainingSec] = useState(JESSY_LIVE_MAX_DURATION_SEC);
  const [micLevel, setMicLevel] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<LiveCreatedOrder | null>(null);

  const liveHandleRef = useRef<ConnectedJessyLiveHandle | null>(null);
  const audioRef = useRef<LivePcmAudioController | null>(null);
  const orderStateRef = useRef<LiveVoiceOrderState>(orderState);
  const sessionMetaRef = useRef<LiveVoiceSessionResponse | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const talkModeRef = useRef<LiveTalkMode>("PTT");
  const isPttHoldingRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const setupReadyRef = useRef(false);
  const closingByUserRef = useRef(false);
  const startNewBubbleRef = useRef(true);

  const sendAudioEndSignal = useCallback(() => {
    if (!setupReadyRef.current || !liveHandleRef.current) return;
    try {
      liveHandleRef.current.session.sendRealtimeInput({ audioStreamEnd: true });
      lastActivityAtRef.current = Date.now();
    } catch { /* socket closing */ }
  }, []);

  const pushTranscript = useCallback((speaker: LiveTranscriptItem["speaker"], raw: string) => {
    const startNew = speaker === "SYSTEM" || startNewBubbleRef.current;
    if (speaker !== "SYSTEM") startNewBubbleRef.current = false;
    setTranscript((prev) => appendTranscriptChunk(prev, speaker, raw, startNew));
  }, []);

  const stopResources = useCallback(() => {
    setupReadyRef.current = false;
    isSpeakingRef.current = false;
    startNewBubbleRef.current = true;
    liveHandleRef.current?.clearPendingCaptions();
    audioRef.current?.stopAll();
    audioRef.current = null;
    try { liveHandleRef.current?.session.close(); } catch { /* already closed */ }
    liveHandleRef.current = null;
    setMicLevel(0);
    setIsMuted(false);
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
  }, []);

  const endCall = useCallback(
    (reason?: string) => {
      closingByUserRef.current = true;
      stopResources();
      if (reason) pushTranscript("SYSTEM", reason);
      setStatus((prev) => (prev === "ORDERED" ? "ORDERED" : "IDLE"));
    },
    [pushTranscript, stopResources]
  );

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
      if (talkModeRef.current === "PTT") {
        audio.setMuted(true);
        setIsMuted(true);
      }

      const meta = await fetchLiveVoiceSessionMeta();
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

      liveHandleRef.current = await connectJessyLiveSession({
        meta,
        audio,
        callbacks: {
          getOrderState: () => orderStateRef.current,
          onSetupComplete: () => {
            setupReadyRef.current = true;
            lastActivityAtRef.current = Date.now();
            setStatus("LISTENING");
            pushTranscript("SYSTEM", "เชื่อมต่อสายคุยสดกับน้อง Jessy แล้ว พูดสั่งสเต๊กได้เลยค่ะ 🥩");
          },
          onSpeakingChange: (playing) => {
            isSpeakingRef.current = playing;
            setStatus((cur) => (cur === "ORDERED" ? cur : playing ? "SPEAKING" : "LISTENING"));
          },
          onActivity: () => { lastActivityAtRef.current = Date.now(); },
          onTranscript: pushTranscript,
          onTurnComplete: () => { startNewBubbleRef.current = true; },
          onStateChange: (next, q) => { orderStateRef.current = next; setOrderState(next); setQuote(q); },
          onOrderCreated: (ord) => {
            setCreatedOrder(ord);
            setStatus("ORDERED");
            pushTranscript("SYSTEM", `สร้างออเดอร์ ${ord.orderNo} เรียบร้อยแล้วค่ะ`);
          },
          onError: (msg) => { stopResources(); setError(msg); setStatus("ERROR"); },
          onClosed: (reason) => {
            stopResources();
            if (!closingByUserRef.current && reason) { setError(reason); setStatus("ERROR"); return; }
            setStatus((cur) => (cur === "ORDERED" || cur === "ERROR" ? cur : "IDLE"));
          },
        },
      });
    } catch (err) {
      stopResources();
      setError(err instanceof Error ? err.message : "ไม่สามารถเริ่มสายคุยเสียงได้");
      setStatus("ERROR");
    }
  }, [pushTranscript, stopResources]);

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
  }, [sendAudioEndSignal]);

  const startPttHold = useCallback(() => {
    if (talkModeRef.current !== "PTT" || !audioRef.current || isPttHoldingRef.current) return;
    isPttHoldingRef.current = true;
    liveHandleRef.current?.clearPendingCaptions();
    audioRef.current.interruptPlayback((p) => { isSpeakingRef.current = p; });
    audioRef.current.setMuted(false);
    setIsMuted(false);
    setIsPttHolding(true);
    lastActivityAtRef.current = Date.now();
  }, []);

  const endPttHold = useCallback(() => {
    if (talkModeRef.current !== "PTT" || !audioRef.current || !isPttHoldingRef.current) return;
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
    audioRef.current.setMuted(true);
    setIsMuted(true);
    setMicLevel(0);
    sendAudioEndSignal();
  }, [sendAudioEndSignal]);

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
  }, [sendAudioEndSignal]);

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
