"use client";

import { Hand, Mic, MicOff, PhoneCall, PhoneOff, RotateCcw, SendHorizontal } from "lucide-react";
import { isVoiceCallConversing } from "@/domain/assistant-widget-policy";
import type { LiveTalkMode, LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";
import { VoiceFabCallControls } from "./VoiceFabCallControls";
import { VoiceTalkModeSelect } from "./VoiceTalkModeSelect";

export type VoicePrimaryActionMode = "INLINE" | "EXTERNAL_FAB";

export function VoiceCallControls(props: {
  status: LiveVoiceStatus;
  talkMode: LiveTalkMode;
  isPttHolding: boolean;
  isMuted: boolean;
  hasResumableSession?: boolean;
  primaryActionMode?: VoicePrimaryActionMode;
  onStart: () => void;
  onEnd: () => void;
  onResetSession?: () => void;
  onToggleMute: () => void;
  onSetTalkMode: (mode: LiveTalkMode) => void;
  onPttStart: () => void;
  onPttEnd: () => void;
  onFinishSpeaking: () => void;
}) {
  const mode = props.primaryActionMode ?? "INLINE";
  const isActive = isVoiceCallConversing(props.status);
  const isBusy = props.status === "CONNECTING" || props.status === "SUBMITTING";

  if (mode === "EXTERNAL_FAB") {
    return (
      <VoiceFabCallControls
        status={props.status}
        talkMode={props.talkMode}
        isPttHolding={props.isPttHolding}
        hasResumableSession={props.hasResumableSession}
        onEnd={props.onEnd}
        onResetSession={props.onResetSession}
        onSetTalkMode={props.onSetTalkMode}
        onFinishSpeaking={props.onFinishSpeaking}
      />
    );
  }

  return (
    <div className="w-full flex flex-col items-center gap-3 pt-1">
      <div className="w-full max-w-sm">
        <VoiceTalkModeSelect
          value={props.talkMode}
          disabled={props.status === "SUBMITTING"}
          onChange={props.onSetTalkMode}
        />
      </div>

      {!isActive && !isBusy ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={props.onStart}
            className="sb-btn px-6 py-3 text-sm sm:text-base font-bold"
          >
            <PhoneCall className="w-4 h-4" />
            <span>
              {props.status === "ORDERED"
                ? "เริ่มสั่งออเดอร์ใหม่"
                : props.hasResumableSession
                  ? "เชื่อมต่อคุยต่อจากเดิม"
                  : "เริ่มคุยเสียงกับน้อง Jessy"}
            </span>
          </button>
          {props.hasResumableSession && props.onResetSession && (
            <button
              type="button"
              onClick={props.onResetSession}
              className="px-3.5 py-2.5 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-mute hover:text-sb-ink text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>เริ่มใหม่</span>
            </button>
          )}
        </div>
      ) : props.talkMode === "PTT" ? (
        <div className="w-full max-w-sm flex flex-col items-center gap-2.5">
          <button
            type="button"
            disabled={!isActive}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              props.onPttStart();
            }}
            onPointerUp={() => props.onPttEnd()}
            onPointerCancel={() => props.onPttEnd()}
            onLostPointerCapture={() => props.onPttEnd()}
            onContextMenu={(e) => e.preventDefault()}
            className={`w-full py-3.5 px-5 rounded-full font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 select-none touch-none transition-all disabled:opacity-50 ${
              props.isPttHolding
                ? "bg-emerald-500 text-white scale-[1.02] shadow-[0_0_24px_rgba(16,185,129,0.5)]"
                : "bg-sb-orange text-[#2b1000] hover:brightness-105"
            }`}
          >
            <Hand className="w-4 h-4" />
            <span>
              {props.status === "CONNECTING"
                ? "กำลังซิงก์สายสักครู่..."
                : props.isPttHolding
                  ? "กำลังพูด... ปล่อยมือเพื่อให้น้อง Jessy ตอบ"
                  : "กดค้างเพื่อพูด · ปล่อยเพื่อให้ตอบทันที"}
            </span>
          </button>
          <button
            type="button"
            onClick={props.onEnd}
            className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>วางสาย</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={props.onFinishSpeaking}
            disabled={!isActive}
            className="px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <SendHorizontal className="w-4 h-4" />
            <span>พูดจบแล้ว (ให้ตอบเลย)</span>
          </button>
          <button
            type="button"
            onClick={props.onToggleMute}
            disabled={!isActive}
            className="px-4 py-2.5 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-ink text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {props.isMuted ? (
              <MicOff className="w-4 h-4 text-rose-400" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
            <span>{props.isMuted ? "เปิดไมค์" : "ปิดไมค์"}</span>
          </button>
          <button
            type="button"
            onClick={props.onEnd}
            className="px-4 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
          >
            <PhoneOff className="w-4 h-4" />
            <span>วางสาย</span>
          </button>
        </div>
      )}
    </div>
  );
}
