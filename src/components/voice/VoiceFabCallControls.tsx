"use client";

import { PhoneOff, RotateCcw, SendHorizontal } from "lucide-react";
import { isVoiceCallConversing } from "@/domain/assistant-widget-policy";
import type { LiveTalkMode, LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";
import { VoiceTalkModeSelect } from "./VoiceTalkModeSelect";

export function VoiceFabCallControls(props: {
  status: LiveVoiceStatus;
  talkMode: LiveTalkMode;
  isPttHolding: boolean;
  hasResumableSession?: boolean;
  onEnd: () => void;
  onResetSession?: () => void;
  onSetTalkMode: (mode: LiveTalkMode) => void;
  onFinishSpeaking: () => void;
}) {
  const isActive = isVoiceCallConversing(props.status);
  const isBusy = props.status === "CONNECTING" || props.status === "SUBMITTING";

  return (
    <div className="w-full flex flex-col gap-2 pt-0.5">
      <VoiceTalkModeSelect
        value={props.talkMode}
        disabled={props.status === "SUBMITTING"}
        onChange={props.onSetTalkMode}
      />

      {!isActive && !isBusy ? (
        <div className="flex items-center justify-between gap-2">
          {props.hasResumableSession && props.onResetSession ? (
            <button
              type="button"
              onClick={props.onResetSession}
              className="px-2.5 py-1 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-mute hover:text-sb-ink text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>เริ่มใหม่</span>
            </button>
          ) : (
            <span />
          )}
          <p className="text-[11px] text-sb-mute text-right leading-snug">
            {props.hasResumableSession
              ? "แตะปุ่มไมค์สีเหลืองเพื่อคุยต่อจากเดิม ↘"
              : "แตะปุ่มไมค์สีเหลืองมุมขวาล่างเพื่อเริ่มคุย ↘"}
          </p>
        </div>
      ) : isBusy ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-sb-mute">
            {props.status === "CONNECTING"
              ? "กำลังเชื่อมต่อสายคุยเสียง..."
              : "กำลังบันทึกออเดอร์..."}
          </span>
          {props.status === "CONNECTING" && (
            <button
              type="button"
              onClick={props.onEnd}
              className="px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>ยกเลิก</span>
            </button>
          )}
        </div>
      ) : props.talkMode === "PTT" ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-sb-mute leading-snug">
            {props.isPttHolding
              ? "กำลังพูด... ปล่อยปุ่มเหลืองเพื่อให้ตอบ"
              : "กดค้างปุ่มเหลืองขวาล่างเพื่อพูด ↘"}
          </span>
          <button
            type="button"
            onClick={props.onEnd}
            className="px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>วางสาย</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={props.onFinishSpeaking}
            disabled={!isActive}
            className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <SendHorizontal className="w-3.5 h-3.5" />
            <span>พูดจบแล้ว (ให้ตอบเลย)</span>
          </button>
          <button
            type="button"
            onClick={props.onEnd}
            className="px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>วางสาย</span>
          </button>
        </div>
      )}
    </div>
  );
}
