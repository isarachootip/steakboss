"use client";

import { useState } from "react";
import { Keyboard, Mic, PhoneOff } from "lucide-react";
import { VoiceCallControls } from "@/components/voice/VoiceCallControls";
import { VoiceTextInputBar } from "@/components/voice/VoiceTextInputBar";
import { isVoiceCallConversing } from "@/domain/assistant-widget-policy";
import type { LiveTalkMode, LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";

export function AssistantVoiceDock(props: {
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
  const [inputMode, setInputMode] = useState<"VOICE" | "TEXT">("VOICE");
  const isActive = isVoiceCallConversing(props.status);

  return (
    <div className="px-3 pb-3 pt-2 border-t border-sb-line bg-sb-panel2/40 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-grid grid-cols-2 gap-0.5 rounded-full bg-sb-panel p-0.5 border border-sb-line text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setInputMode("VOICE")}
            className={`px-2.5 py-1 rounded-full inline-flex items-center gap-1 ${
              inputMode === "VOICE" ? "bg-sb-pink text-[#1a1205]" : "text-sb-mute"
            }`}
          >
            <Mic className="w-3 h-3" />
            <span>พูด</span>
          </button>
          <button
            type="button"
            onClick={() => setInputMode("TEXT")}
            className={`px-2.5 py-1 rounded-full inline-flex items-center gap-1 ${
              inputMode === "TEXT" ? "bg-sb-pink text-[#1a1205]" : "text-sb-mute"
            }`}
          >
            <Keyboard className="w-3 h-3" />
            <span>พิมพ์</span>
          </button>
        </div>
        {inputMode === "TEXT" && isActive && (
          <button
            type="button"
            onClick={props.onEnd}
            className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-bold inline-flex items-center gap-1"
          >
            <PhoneOff className="w-3 h-3" />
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
          primaryActionMode="EXTERNAL_FAB"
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
        <VoiceTextInputBar status={props.status} compact onSendText={props.onSendText} />
      )}
    </div>
  );
}
