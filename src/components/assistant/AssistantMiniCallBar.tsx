"use client";

import {
  Maximize2,
  PhoneOff,
  SendHorizontal,
  ShoppingBag,
} from "lucide-react";
import { isVoiceCallConversing } from "@/domain/assistant-widget-policy";
import type { LiveTalkMode, LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.max(0, totalSeconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function AssistantMiniCallBar(props: {
  status: LiveVoiceStatus;
  talkMode: LiveTalkMode;
  isPttHolding: boolean;
  isMuted: boolean;
  remainingSec: number;
  cartPackCount: number;
  onExpand: () => void;
  onEnd: () => void;
  onFinishSpeaking: () => void;
}) {
  const isLive = isVoiceCallConversing(props.status);

  const subLabel =
    props.status === "CONNECTING"
      ? "กำลังต่อสาย..."
      : props.status === "THINKING"
        ? "กำลังตรวจสอบ..."
        : props.status === "SUBMITTING"
          ? "กำลังสร้างออเดอร์..."
          : props.talkMode === "PTT"
          ? props.isPttHolding
            ? "ปล่อยเพื่อให้ตอบ"
            : `${formatClock(props.remainingSec)} · กดค้างปุ่ม →`
          : props.isMuted
            ? `${formatClock(props.remainingSec)} · ปิดไมค์อยู่`
            : formatClock(props.remainingSec);

  return (
    <div
      className={`min-w-0 bg-sb-panel/95 backdrop-blur border rounded-2xl shadow-2xl px-3 py-2 flex items-center gap-2 transition-colors ${
        props.isPttHolding ? "border-emerald-400/70" : "border-sb-pink/50"
      }`}
    >
      <button
        type="button"
        onClick={props.onExpand}
        className="flex items-center gap-2 min-w-0 text-left pr-0.5"
        aria-label="ขยายหน้าต่างน้อง Jessy"
      >
        <span
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            props.isPttHolding
              ? "bg-emerald-400 animate-ping"
              : props.status === "SPEAKING"
                ? "bg-sb-pink animate-ping"
                : isLive
                  ? "bg-emerald-400 animate-pulse"
                  : "bg-amber-400 animate-pulse"
          }`}
        />
        <div className="min-w-0 leading-tight">
          <p
            className={`text-xs font-bold truncate ${
              props.isPttHolding ? "text-emerald-300" : "text-sb-ink"
            }`}
          >
            {props.isPttHolding ? "กำลังพูด..." : "น้อง Jessy"}
          </p>
          <p className="text-[11px] font-mono text-sb-mute truncate">
            {subLabel}
          </p>
        </div>
        {props.cartPackCount > 0 && (
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-sb-pink/20 text-sb-pink2 text-[11px] font-bold shrink-0">
            <ShoppingBag className="w-3 h-3" />
            {props.cartPackCount}
          </span>
        )}
      </button>

      {props.talkMode === "AUTO" && (
        <button
          type="button"
          onClick={props.onFinishSpeaking}
          disabled={!isLive}
          className="p-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 shrink-0"
          aria-label="พูดจบแล้ว ให้ตอบเลย"
          title="พูดจบแล้ว ให้ตอบเลย"
        >
          <SendHorizontal className="w-3.5 h-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={props.onExpand}
        className="p-2 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-ink shrink-0"
        aria-label="เปิดหน้าต่างเต็ม"
        title="ขยายหน้าต่าง"
      >
        <Maximize2 className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={props.onEnd}
        className="p-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white shrink-0"
        aria-label="วางสาย"
        title="วางสาย"
      >
        <PhoneOff className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
