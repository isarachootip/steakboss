"use client";

import {
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Minus,
  PhoneCall,
  X,
} from "lucide-react";
import {
  resolveAssistantFabState,
  type AssistantFabTone,
  type AssistantPanelTab,
} from "@/domain/assistant-fab-state";
import type { LiveTalkMode, LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";

const TONE_CLASS: Record<AssistantFabTone, string> = {
  GOLD: "bg-sb-pink text-[#1a1205] hover:brightness-110",
  GOLD_PULSE:
    "bg-sb-pink text-[#1a1205] hover:brightness-110 ring-4 ring-sb-pink/30",
  ACTIVE_HOLD:
    "bg-emerald-500 text-white scale-110 shadow-[0_0_28px_rgba(16,185,129,0.65)] ring-4 ring-emerald-400/40",
  MUTED: "bg-rose-600 text-white hover:bg-rose-500 ring-2 ring-rose-400/40",
  BUSY: "bg-sb-pink/85 text-[#1a1205] cursor-wait",
};

const CAPTION_TONE_CLASS: Record<AssistantFabTone, string> = {
  GOLD: "bg-sb-panel/95 text-sb-ink border-sb-pink/50",
  GOLD_PULSE: "bg-sb-panel/95 text-sb-pink2 border-sb-pink/60",
  ACTIVE_HOLD: "bg-emerald-600/95 text-white border-emerald-400/60",
  MUTED: "bg-rose-950/95 text-rose-100 border-rose-500/50",
  BUSY: "bg-sb-panel/95 text-sb-mute border-sb-line",
};

export function AssistantVoiceFab(props: {
  panelOpen: boolean;
  activeTab: AssistantPanelTab;
  voiceStatus: LiveVoiceStatus;
  talkMode: LiveTalkMode;
  isPttHolding: boolean;
  isMuted: boolean;
  hideCaption?: boolean;
  onTogglePanel: () => void;
  onStartCall: () => void;
  onToggleMute: () => void;
  onPttStart: () => void;
  onPttEnd: () => void;
}) {
  const view = resolveAssistantFabState({
    panelOpen: props.panelOpen,
    activeTab: props.activeTab,
    voiceStatus: props.voiceStatus,
    talkMode: props.talkMode,
    isPttHolding: props.isPttHolding,
    isMuted: props.isMuted,
  });

  const isPtt = view.action === "PTT_HOLD";
  const showCaption = Boolean(view.caption) && !props.hideCaption;
  const isCaptionClickable =
    view.action === "START_CALL" || view.action === "TOGGLE_MUTE";

  function handleClick() {
    if (view.action === "OPEN_PANEL" || view.action === "CLOSE_PANEL" || view.action === "MINIMIZE_PANEL") {
      props.onTogglePanel();
    } else if (view.action === "START_CALL") {
      props.onStartCall();
    } else if (view.action === "TOGGLE_MUTE") {
      props.onToggleMute();
    }
  }

  return (
    <div className="flex items-center gap-2 shrink-0">
      {showCaption &&
        (isCaptionClickable ? (
          <button
            type="button"
            onClick={handleClick}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border shadow-lg backdrop-blur whitespace-nowrap transition-colors ${CAPTION_TONE_CLASS[view.tone]}`}
          >
            {view.caption}
          </button>
        ) : (
          <span
            className={`px-3 py-1.5 rounded-full text-xs font-bold border shadow-lg backdrop-blur whitespace-nowrap select-none pointer-events-none ${CAPTION_TONE_CLASS[view.tone]}`}
          >
            {view.caption}
          </span>
        ))}

      <button
        type="button"
        disabled={view.disabled}
        aria-label={view.ariaLabel}
        title={view.ariaLabel}
        onClick={isPtt ? undefined : handleClick}
        onPointerDown={
          isPtt
            ? (e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                props.onPttStart();
              }
            : undefined
        }
        onPointerUp={isPtt ? () => props.onPttEnd() : undefined}
        onPointerCancel={isPtt ? () => props.onPttEnd() : undefined}
        onLostPointerCapture={isPtt ? () => props.onPttEnd() : undefined}
        onContextMenu={isPtt ? (e) => e.preventDefault() : undefined}
        onKeyDown={
          isPtt
            ? (e) => {
                if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                  e.preventDefault();
                  props.onPttStart();
                }
              }
            : undefined
        }
        onKeyUp={
          isPtt
            ? (e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  props.onPttEnd();
                }
              }
            : undefined
        }
        className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-full shadow-2xl grid place-items-center transition-all shrink-0 select-none touch-none ${TONE_CLASS[view.tone]}`}
      >
        {(view.tone === "GOLD_PULSE" || view.tone === "ACTIVE_HOLD") && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-full animate-ping opacity-30 ${
              view.tone === "ACTIVE_HOLD" ? "bg-emerald-400" : "bg-sb-pink"
            }`}
          />
        )}

        {view.action === "BUSY" ? (
          <Loader2 className="w-6 h-6 animate-spin" />
        ) : view.action === "CLOSE_PANEL" ? (
          <X className="w-6 h-6" />
        ) : view.action === "MINIMIZE_PANEL" ? (
          <Minus className="w-6 h-6" />
        ) : view.action === "START_CALL" ? (
          <PhoneCall className="w-6 h-6" />
        ) : view.action === "TOGGLE_MUTE" && props.isMuted ? (
          <MicOff className="w-6 h-6" />
        ) : view.action === "PTT_HOLD" || view.action === "TOGGLE_MUTE" ? (
          <Mic className="w-6 h-6" />
        ) : (
          <span className="relative grid place-items-center">
            <Mic className="w-6 h-6" />
            <span className="absolute -bottom-1.5 -right-2 w-4 h-4 rounded-full bg-sb-panel border border-sb-pink text-sb-pink2 grid place-items-center">
              <MessageCircle className="w-2.5 h-2.5" />
            </span>
          </span>
        )}
      </button>
    </div>
  );
}
