"use client";

import { Loader2, Mic, MicOff, Volume2 } from "lucide-react";
import {
  resolveVoiceMicOrbState,
  type VoiceMicOrbState,
} from "@/domain/assistant-widget-policy";
import type { LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";

const ORB_CONTAINER_CLASS: Record<VoiceMicOrbState, string> = {
  DISCONNECTED:
    "bg-zinc-700/80 border-2 border-red-500 shadow-[0_0_12px_rgba(239,68,68,0.28)]",
  BUSY: "bg-sb-panel2 border border-sb-line",
  SPEAKING:
    "bg-gradient-to-br from-amber-400 via-sb-pink to-rose-600 shadow-[0_0_24px_rgba(244,114,182,0.45)]",
  LISTENING:
    "bg-gradient-to-br from-emerald-500 to-teal-700 shadow-[0_0_20px_rgba(16,185,129,0.4)]",
  MUTED:
    "bg-zinc-800 border-2 border-rose-500/80",
};

export function VoiceMicOrb({
  status,
  isMuted,
  size = "sm",
  scale,
}: {
  status: LiveVoiceStatus;
  isMuted: boolean;
  size?: "sm" | "md";
  scale?: number;
}) {
  const orbState = resolveVoiceMicOrbState(status, isMuted);
  const sizeClass = size === "md" ? "w-14 h-14 sm:w-16 sm:h-16" : "w-14 h-14";
  const iconSizeClass = size === "md" ? "w-7 h-7" : "w-6 h-6";
  const speakingScaleClass =
    scale === undefined && orbState === "SPEAKING" ? "scale-105" : "";

  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 grid place-items-center transition-transform duration-150 ${ORB_CONTAINER_CLASS[orbState]} ${speakingScaleClass}`}
      style={scale !== undefined ? { transform: `scale(${scale.toFixed(3)})` } : undefined}
    >
      {orbState === "BUSY" ? (
        <Loader2 className={`${iconSizeClass} text-white animate-spin`} />
      ) : orbState === "SPEAKING" ? (
        <Volume2 className={`${iconSizeClass} text-white animate-pulse`} />
      ) : orbState === "MUTED" ? (
        <MicOff className={`${iconSizeClass} text-rose-300`} />
      ) : orbState === "DISCONNECTED" ? (
        <Mic className={`${iconSizeClass} text-zinc-300`} />
      ) : (
        <Mic className={`${iconSizeClass} text-white`} />
      )}
    </div>
  );
}
