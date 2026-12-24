import type { Session } from "@google/genai";
import type { MutableRefObject } from "react";
import type {
  VoiceOrderSubmitSource,
} from "@/domain/jessy-live-confirmation";
import type { LiveMissingField, LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveTalkMode, LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import type { LiveCreatedOrder, LiveQuoteSnapshot } from "./jessy-live-tools";
import type { JessyLiveUsageTracker } from "./jessy-live-usage-tracker";
import type { LiveVoiceStatus } from "./useJessyLiveVoice";

export type SubmitOrderUnifiedResult =
  | { status: "CREATED"; order: LiveCreatedOrder }
  | { status: "IN_PROGRESS" }
  | { status: "NEEDS_INFO"; missingFields: LiveMissingField[]; error: string }
  | { status: "ERROR"; error: string };

export interface ConnectJessyLiveCallbacks {
  getOrderState: () => LiveVoiceOrderState;
  isOrderSubmitting?: () => boolean;
  getCreatedOrder?: () => LiveCreatedOrder | null;
  submitOrderUnified?: (source: VoiceOrderSubmitSource) => Promise<SubmitOrderUnifiedResult>;
  onSetupComplete: () => void;
  onSpeakingChange: (speaking: boolean) => void;
  onActivity: () => void;
  onTranscript: (speaker: "USER" | "JESSY" | "SYSTEM", text: string) => void;
  onTurnComplete: (producedOutput?: boolean) => void;
  onResponseProgress?: () => void;
  onEmptyTurn?: () => void;
  onUnintelligibleInput?: () => void;
  onToolResponseSent?: (toolNames: string[]) => void;
  onGoAway?: () => void;
  onResumptionUpdate?: (newHandle: string | null, resumable: boolean) => void;
  onUsageMetadata?: (usage: unknown) => void;
  onOutputCollapse?: () => void;
  onStateChange: (next: LiveVoiceOrderState, quote: LiveQuoteSnapshot | null) => void;
  onOrderSubmittingChange?: (submitting: boolean) => void;
  onOrderCreated: (order: LiveCreatedOrder) => void;
  onError: (message: string) => void;
  onClosed: (reasonMessage: string | null, isFatal: boolean) => void;
}

export interface ConnectedJessyLiveHandle {
  session: Session;
  flushPendingCaptions: () => void;
  clearPendingTimers: () => void;
}

export type LiveRecoveryReason =
  | "collapse"
  | "goAway"
  | "watchdog"
  | "disconnect"
  | "manual"
  | "modeSwitch";

export interface ManagedSocketMode {
  initialUserPrompt?: string;
  suppressInitialGreeting?: boolean;
  sessionResumptionHandle?: string;
  isRecovery?: boolean;
}

export interface LiveSessionRunnerDeps {
  liveHandleRef: MutableRefObject<ConnectedJessyLiveHandle | null>;
  audioRef: MutableRefObject<LivePcmAudioController | null>;
  orderStateRef: MutableRefObject<LiveVoiceOrderState>;
  sessionMetaRef: MutableRefObject<LiveVoiceSessionResponse | null>;
  transcriptRef: MutableRefObject<LiveTranscriptItem[]>;
  usageTrackerRef: MutableRefObject<JessyLiveUsageTracker | null>;
  resumptionHandleRef: MutableRefObject<string | null>;
  talkModeRef: MutableRefObject<LiveTalkMode>;
  lastActivityAtRef: MutableRefObject<number>;
  isSpeakingRef: MutableRefObject<boolean>;
  setupReadyRef: MutableRefObject<boolean>;
  closingByUserRef: MutableRefObject<boolean>;
  startNewBubbleRef: MutableRefObject<boolean>;
  sessionSeqRef: MutableRefObject<number>;
  recoveryCountRef: MutableRefObject<number>;
  watchdogTimerRef: MutableRefObject<number | null>;
  triggerWatchdogRef: MutableRefObject<(() => void) | null>;
  manualRefreshRef: MutableRefObject<(() => void) | null>;
  switchTalkModeRef: MutableRefObject<((nextMode: LiveTalkMode) => void) | null>;
  submitOrderUnifiedRef?: MutableRefObject<
    ((source: VoiceOrderSubmitSource) => Promise<SubmitOrderUnifiedResult>) | null
  >;
  getIsOrderSubmittingRef?: MutableRefObject<boolean>;
  getCreatedOrderRef?: MutableRefObject<LiveCreatedOrder | null>;
  forceReleasePtt: () => void;
  clearWatchdog: () => void;
  closeSocketOnly: () => void;
  stopResources: () => void;
  pushTranscript: (speaker: LiveTranscriptItem["speaker"], raw: string) => void;
  setStatus: (updater: LiveVoiceStatus | ((cur: LiveVoiceStatus) => LiveVoiceStatus)) => void;
  setSessionMeta: (meta: LiveVoiceSessionResponse) => void;
  setOrderState: (next: LiveVoiceOrderState) => void;
  setQuote: (quote: LiveQuoteSnapshot | null) => void;
  setCreatedOrder: (order: LiveCreatedOrder) => void;
  setError: (msg: string | null) => void;
}

export const RECOVERY_NOTICE: Record<LiveRecoveryReason, string> = {
  goAway: "ระบบกำลังต่ออายุสายสนทนาให้อัตโนมัติโดยเก็บตะกร้าเดิมไว้ค่ะ...",
  watchdog: "น้อง Jessy ตอบช้ากว่าปกติ กำลังเชื่อมต่อสายใหม่ให้โดยเก็บตะกร้าเดิมไว้ค่ะ...",
  disconnect: "สายสนทนาหลุดชั่วคราว กำลังเชื่อมต่อต่อจากจุดเดิมให้ค่ะ...",
  manual: "กำลังรีเฟรชสายสนทนาโดยต่อจากจุดเดิมและเก็บตะกร้าเดิมไว้ค่ะ...",
  collapse: "สัญญาณเสียง AI สะดุดชั่วคราว กำลังเชื่อมต่อต่อจากจุดเดิมให้ค่ะ...",
  modeSwitch: "กำลังสลับโหมดไมโครโฟนโดยเก็บตะกร้าและบทสนทนาเดิมไว้ค่ะ...",
};
