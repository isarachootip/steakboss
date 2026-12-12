"use client";

import { useCallback, type MutableRefObject } from "react";
import { applyLiveDeliveryDetails, type LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import {
  fetchLiveOrderQuote,
  submitLiveVoiceOrder,
  type LiveCreatedOrder,
  type LiveQuoteSnapshot,
} from "./jessy-live-tools";
import type { LiveVoiceStatus } from "./useJessyLiveVoice";

export function useJessyLiveOrderActions(params: {
  sessionMetaRef: MutableRefObject<LiveVoiceSessionResponse | null>;
  orderStateRef: MutableRefObject<LiveVoiceOrderState>;
  setOrderState: (next: LiveVoiceOrderState) => void;
  setQuote: (quote: LiveQuoteSnapshot | null) => void;
  setCreatedOrder: (order: LiveCreatedOrder) => void;
  setStatus: (status: LiveVoiceStatus) => void;
  setError: (msg: string | null) => void;
  pushTranscript: (speaker: "USER" | "JESSY" | "SYSTEM", text: string) => void;
  endCall: (reason?: string) => void;
}) {
  const {
    sessionMetaRef, orderStateRef, setOrderState, setQuote,
    setCreatedOrder, setStatus, setError, pushTranscript, endCall,
  } = params;

  const applySavedAddressManual = useCallback(async () => {
    const meta = sessionMetaRef.current;
    if (!meta?.savedAddress) return;
    const next = applyLiveDeliveryDetails(orderStateRef.current, { useSavedAddress: true }, meta.savedAddress);
    orderStateRef.current = next;
    setOrderState(next);
    setQuote(await fetchLiveOrderQuote(next));
  }, [orderStateRef, sessionMetaRef, setOrderState, setQuote]);

  const submitOrderManual = useCallback(async () => {
    const meta = sessionMetaRef.current;
    if (!meta) return;
    setStatus("SUBMITTING");
    pushTranscript("SYSTEM", "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่ค่ะ...");
    const res = await submitLiveVoiceOrder({ state: orderStateRef.current, channel: meta.channel });
    if (!res.ok) { setError(res.error); setStatus("LISTENING"); return; }
    setCreatedOrder(res.order);
    setStatus("ORDERED");
    endCall(`ยืนยันเปิดออเดอร์ ${res.order.orderNo} เรียบร้อยแล้วค่ะ`);
  }, [endCall, orderStateRef, pushTranscript, sessionMetaRef, setCreatedOrder, setError, setStatus]);

  return { applySavedAddressManual, submitOrderManual };
}
