"use client";

import { useState } from "react";
import { Keyboard, Mic, PhoneOff } from "lucide-react";
import { isVoiceCallConversing } from "@/domain/assistant-widget-policy";
import type { LiveTalkMode, LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";
import { VoiceCallControls } from "./VoiceCallControls";
import { VoiceTextInputBar } from "./VoiceTextInputBar";

export type VoiceInputMode = "VOICE" | "TEXT";

export function VoiceBottomActionDock(props: {
  status: LiveVoiceStatus;
  talkMode: LiveTalkMode;
  isPttHolding: boolean;
  isMuted: boolean;
  hasResumableSession?: boolean;
  onStart: () => void;
  onEnd: () => void;
  onResetSession?: () => void;
  onToggleMute: () => void;
  onSetTalkMode: (mode: LiveTalkMode) => void;
  onPttStart: () => void;
  onPttEnd: () => void;
  onFinishSpeaking: () => void;
  onSendText: (text: string) => void;
}) {
  const [inputMode, setInputMode] = useState<VoiceInputMode>("VOICE");
  const isActive = isVoiceCallConversing(props.status);

  return (
    <section className="sb-panel p-4 sm:p-5 space-y-3.5 sticky bottom-2 z-20 shadow-[0_-8px_28px_rgba(0,0,0,0.35)]">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-grid grid-cols-2 gap-1 rounded-full bg-sb-panel2 p-1 border border-sb-line text-xs font-bold">
          <button
            type="button"
            onClick={() => setInputMode("VOICE")}
            className={`px-3.5 py-1.5 rounded-full inline-flex items-center justify-center gap-1.5 transition-colors ${
              inputMode === "VOICE"
                ? "bg-sb-pink text-[#1a1205]"
                : "text-sb-mute hover:text-sb-ink"
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>โหมดพูด</span>
          </button>
          <button
            type="button"
            onClick={() => setInputMode("TEXT")}
            className={`px-3.5 py-1.5 rounded-full inline-flex items-center justify-center gap-1.5 transition-colors ${
              inputMode === "TEXT"
                ? "bg-sb-pink text-[#1a1205]"
                : "text-sb-mute hover:text-sb-ink"
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>โหมดพิมพ์ (Key)</span>
          </button>
        </div>

        {inputMode === "TEXT" && isActive && (
          <button
            type="button"
            onClick={props.onEnd}
            className="px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>วางสาย</span>
          </button>
        )}
      </div>

      {inputMode === "VOICE" ? (
        <VoiceCallControls
          status={props.status}
          talkMode={props.talkMode}
          isPttHolding={props.isPttHolding}
          isMuted={props.isMuted}
          hasResumableSession={props.hasResumableSession}
          onStart={props.onStart}
          onEnd={props.onEnd}
          onResetSession={props.onResetSession}
          onToggleMute={props.onToggleMute}
          onSetTalkMode={props.onSetTalkMode}
          onPttStart={props.onPttStart}
          onPttEnd={props.onPttEnd}
          onFinishSpeaking={props.onFinishSpeaking}
        />
      ) : (
        <VoiceTextInputBar status={props.status} onSendText={props.onSendText} />
      )}
    </section>
  );
}
