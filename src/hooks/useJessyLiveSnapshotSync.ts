"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import { hasResumableLiveSession } from "@/domain/jessy-live-recovery";
import {
  clearLiveVoiceSnapshot,
  loadLiveVoiceSnapshot,
  saveLiveVoiceSnapshot,
} from "@/domain/jessy-live-snapshot";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import type { LiveCreatedOrder, LiveQuoteSnapshot } from "./jessy-live-tools";

export function useJessyLiveSnapshotSync(params: {
  orderState: LiveVoiceOrderState;
  quote: LiveQuoteSnapshot | null;
  transcript: LiveTranscriptItem[];
  createdOrder: LiveCreatedOrder | null;
  orderStateRef: MutableRefObject<LiveVoiceOrderState>;
  transcriptRef: MutableRefObject<LiveTranscriptItem[]>;
  setOrderState: (next: LiveVoiceOrderState) => void;
  setQuote: (next: LiveQuoteSnapshot | null) => void;
  setTranscript: (next: LiveTranscriptItem[]) => void;
}): void {
  const {
    orderState, quote, transcript, createdOrder,
    orderStateRef, transcriptRef, setOrderState, setQuote, setTranscript,
  } = params;
  const hydratedRef = useRef(false);

  useEffect(() => {
    const saved = loadLiveVoiceSnapshot();
    if (saved && hasResumableLiveSession(saved.orderState, saved.transcript)) {
      orderStateRef.current = saved.orderState;
      transcriptRef.current = saved.transcript;
      setOrderState(saved.orderState);
      setQuote(saved.quote);
      setTranscript(saved.transcript);
    }
    hydratedRef.current = true;
  }, [orderStateRef, setOrderState, setQuote, setTranscript, transcriptRef]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    if (createdOrder) {
      clearLiveVoiceSnapshot();
      return;
    }
    if (hasResumableLiveSession(orderState, transcript)) {
      saveLiveVoiceSnapshot({ orderState, quote, transcript });
    }
  }, [createdOrder, orderState, quote, transcript]);
}
