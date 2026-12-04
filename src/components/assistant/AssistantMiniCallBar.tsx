"use client";

import {
  Hand,
  Maximize2,
  Mic,
  MicOff,
  PhoneOff,
  SendHorizontal,
  ShoppingBag,
} from "lucide-react";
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
  onToggleMute: () => void;
  onPttStart: () => void;
  onPttEnd: () => void;
  onFinishSpeaking: () => void;
}) {
  const isLive = props.status === "LISTENING" || props.status === "SPEAKING";

  return (
    <div className="fixed right-3 sm:right-5 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 max-w-[calc(100vw-1.5rem)] bg-sb-panel/95 backdrop-blur border border-sb-pink/50 rounded-2xl shadow-2xl px-3 py-2.5 flex items-center gap-2">
      <button
        type="button"
        onClick={props.onExpand}
        className="flex items-center gap-2 min-w-0 text-left pr-1"
        aria-label="ขยายหน้าต่างน้อง Jessy"
      >
        <span
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            props.status === "SPEAKING"
              ? "bg-sb-pink animate-ping"
              : isLive
                ? "bg-emerald-400 animate-pulse"
                : "bg-amber-400 animate-pulse"
          }`}
        />
        <div className="min-w-0 leading-tight">
          <p className="text-xs font-bold text-sb-ink truncate">น้อง Jessy</p>
          <p className="text-[11px] font-mono text-sb-mute">
            {props.status === "CONNECTING"
              ? "กำลังต่อสาย..."
              : props.status === "SUBMITTING"
                ? "กำลังสร้างออเดอร์..."
                : formatClock(props.remainingSec)}
          </p>
        </div>
        {props.cartPackCount > 0 && (
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-sb-pink/20 text-sb-pink2 text-[11px] font-bold shrink-0">
            <ShoppingBag className="w-3 h-3" />
            {props.cartPackCount}
          </span>
        )}
      </button>

      {props.talkMode === "PTT" ? (
        <button
          type="button"
          disabled={!isLive}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            props.onPttStart();
          }}
          onPointerUp={() => props.onPttEnd()}
          onPointerCancel={() => props.onPttEnd()}
          onContextMenu={(e) => e.preventDefault()}
          className={`px-3.5 py-2 rounded-full font-bold text-xs inline-flex items-center gap-1.5 select-none touch-none transition-all disabled:opacity-50 ${
            props.isPttHolding
              ? "bg-emerald-500 text-white scale-105 shadow-[0_0_20px_rgba(16,185,129,0.55)]"
              : "bg-sb-orange text-[#2b1000] hover:brightness-105"
          }`}
        >
          <Hand className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">
            {props.isPttHolding ? "ปล่อยเพื่อให้ตอบ" : "กดค้างพูด"}
          </span>
        </button>
      ) : (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={props.onFinishSpeaking}
            disabled={!isLive}
            className="p-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
            aria-label="พูดจบแล้ว ให้ตอบเลย"
            title="พูดจบแล้ว ให้ตอบเลย"
          >
            <SendHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={props.onToggleMute}
            disabled={!isLive}
            className="p-2 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-ink disabled:opacity-50"
            aria-label={props.isMuted ? "เปิดไมค์" : "ปิดไมค์"}
            title={props.isMuted ? "เปิดไมค์" : "ปิดไมค์"}
          >
            {props.isMuted ? (
              <MicOff className="w-4 h-4 text-rose-400" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={props.onExpand}
        className="p-2 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-ink"
        aria-label="เปิดหน้าต่างเต็ม"
        title="ขยายหน้าต่าง"
      >
        <Maximize2 className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={props.onEnd}
        className="p-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white"
        aria-label="วางสาย"
        title="วางสาย"
      >
        <PhoneOff className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
