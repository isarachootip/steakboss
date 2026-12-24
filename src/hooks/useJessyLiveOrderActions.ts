"use client";

import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import {
  CREATING_ORDER_JESSY_MESSAGE,
  createInitialVoiceOrderProgress,
  LIVE_PREPARING_QR_STEP_DELAY_MS,
  MISSING_FIELD_LABELS,
  type VoiceOrderProgressState,
  type VoiceOrderSubmitSource,
} from "@/domain/jessy-live-confirmation";
import {
  applyLiveDeliveryDetails,
  getMissingLiveOrderFields,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import { clearLiveVoiceSnapshot } from "@/domain/jessy-live-snapshot";
import {
  announceOrderSubmittingFeedback,
  playOrderCreatedSuccessChime,
  stopOrderSubmittingFeedback,
} from "@/lib/audio/voice-order-feedback";
import type { LiveDeliveryArgs, LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import type { SubmitOrderUnifiedResult } from "./jessy-live-runner-types";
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
  createdOrderRef: MutableRefObject<LiveCreatedOrder | null>;
  isSpeakingRef: MutableRefObject<boolean>;
  isOrderSubmittingRef: MutableRefObject<boolean>;
  setOrderState: (next: LiveVoiceOrderState) => void;
  setQuote: (quote: LiveQuoteSnapshot | null) => void;
  setCreatedOrder: (order: LiveCreatedOrder) => void;
  setOrderProgress: Dispatch<SetStateAction<VoiceOrderProgressState>>;
  setStatus: Dispatch<SetStateAction<LiveVoiceStatus>>;
  setError: (msg: string | null) => void;
  pushTranscript: (speaker: "USER" | "JESSY" | "SYSTEM", text: string) => void;
  endCall: (reason?: string) => void;
}) {
  const {
    sessionMetaRef, orderStateRef, createdOrderRef, isSpeakingRef, isOrderSubmittingRef,
    setOrderState, setQuote, setCreatedOrder, setOrderProgress, setStatus, setError,
    pushTranscript, endCall,
  } = params;

  const inFlightPromiseRef = useRef<Promise<SubmitOrderUnifiedResult> | null>(null);

  const applySavedAddressManual = useCallback(async () => {
    const meta = sessionMetaRef.current;
    if (!meta?.savedAddress) return;
    const next = applyLiveDeliveryDetails(orderStateRef.current, { useSavedAddress: true }, meta.savedAddress);
    orderStateRef.current = next;
    setOrderState(next);
    setQuote(await fetchLiveOrderQuote(next));
  }, [orderStateRef, sessionMetaRef, setOrderState, setQuote]);

  const submitOrderUnified = useCallback(
    async (source: VoiceOrderSubmitSource): Promise<SubmitOrderUnifiedResult> => {
      if (createdOrderRef.current) {
        return { status: "CREATED", order: createdOrderRef.current };
      }
      if (inFlightPromiseRef.current) {
        return source === "TOOL" ? { status: "IN_PROGRESS" } : inFlightPromiseRef.current;
      }

      const state = orderStateRef.current;
      const missingFields = getMissingLiveOrderFields(state);
      if (missingFields.length > 0 || !state.deliveryMethod) {
        const readable = missingFields.map((f) => MISSING_FIELD_LABELS[f]).join(", ");
        const error = `ข้อมูลยังไม่ครบ: ${readable}`;
        setOrderProgress({ phase: "NEEDS_INFO", missingFields, errorMessage: error });
        setStatus((cur) => (cur === "THINKING" || cur === "SUBMITTING" ? "LISTENING" : cur));
        return { status: "NEEDS_INFO", missingFields, error };
      }

      const channel = sessionMetaRef.current?.channel ?? "WEB";
      isOrderSubmittingRef.current = true;
      setError(null);
      setStatus("SUBMITTING");
      setOrderProgress({ phase: "CREATING_ORDER", missingFields: [], errorMessage: null });
      pushTranscript("JESSY", CREATING_ORDER_JESSY_MESSAGE);
      announceOrderSubmittingFeedback();

      const qrStepTimer = window.setTimeout(() => {
        setOrderProgress((cur) =>
          cur.phase === "CREATING_ORDER" ? { ...cur, phase: "PREPARING_QR" } : cur
        );
      }, LIVE_PREPARING_QR_STEP_DELAY_MS);

      const run = (async (): Promise<SubmitOrderUnifiedResult> => {
        try {
          const res = await submitLiveVoiceOrder({ state, channel });
          if (!res.ok) {
            setOrderProgress({ phase: "ERROR", missingFields: [], errorMessage: res.error });
            setStatus((cur) => (cur === "ORDERED" ? cur : isSpeakingRef.current ? "SPEAKING" : "LISTENING"));
            return { status: "ERROR", error: res.error };
          }
          stopOrderSubmittingFeedback();
          playOrderCreatedSuccessChime();
          clearLiveVoiceSnapshot();
          createdOrderRef.current = res.order;
          setCreatedOrder(res.order);
          setOrderProgress({ phase: "CREATED", missingFields: [], errorMessage: null });
          setStatus("ORDERED");
          pushTranscript("SYSTEM", `สร้างออเดอร์ ${res.order.orderNo} เรียบร้อยแล้วค่ะ`);
          if (source === "MANUAL" || source === "AUTO_GUARD") {
            endCall(`ยืนยันเปิดออเดอร์ ${res.order.orderNo} เรียบร้อยแล้วค่ะ`);
          }
          return { status: "CREATED", order: res.order };
        } finally {
          window.clearTimeout(qrStepTimer);
          isOrderSubmittingRef.current = false;
          inFlightPromiseRef.current = null;
        }
      })();

      inFlightPromiseRef.current = run;
      return run;
    },
    [
      createdOrderRef, endCall, isOrderSubmittingRef, isSpeakingRef, orderStateRef,
      pushTranscript, sessionMetaRef, setCreatedOrder, setError, setOrderProgress, setStatus,
    ]
  );

  const submitOrderManual = useCallback(async () => {
    await submitOrderUnified("MANUAL");
  }, [submitOrderUnified]);

  const submitMissingInfoAndOrder = useCallback(
    async (patch: LiveDeliveryArgs) => {
      const next = applyLiveDeliveryDetails(
        orderStateRef.current,
        patch,
        sessionMetaRef.current?.savedAddress ?? null
      );
      orderStateRef.current = next;
      setOrderState(next);
      const nextQuote = await fetchLiveOrderQuote(next);
      setQuote(nextQuote);
      await submitOrderUnified("MANUAL");
    },
    [orderStateRef, sessionMetaRef, setOrderState, setQuote, submitOrderUnified]
  );

  const resetOrderProgress = useCallback(() => {
    setOrderProgress(createInitialVoiceOrderProgress());
  }, [setOrderProgress]);

  return {
    applySavedAddressManual,
    submitOrderUnified,
    submitOrderManual,
    submitMissingInfoAndOrder,
    resetOrderProgress,
  };
}
