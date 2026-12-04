"use client";

import { useId } from "react";
import { ChevronDown, Mic } from "lucide-react";
import type { LiveTalkMode } from "@/hooks/useJessyLiveVoice";

export function VoiceTalkModeSelect({
  value,
  disabled = false,
  onChange,
}: {
  value: LiveTalkMode;
  disabled?: boolean;
  onChange: (mode: LiveTalkMode) => void;
}) {
  const selectId = useId();

  return (
    <div className="w-full flex items-center justify-between gap-2.5">
      <label
        htmlFor={selectId}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-sb-mute shrink-0"
      >
        <Mic className="w-3.5 h-3.5 text-sb-pink" />
        <span>โหมดไมค์</span>
      </label>

      <div className="relative flex-1 max-w-[230px]">
        <select
          id={selectId}
          aria-label="เลือกโหมดไมโครโฟน"
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const next = e.target.value === "AUTO" ? "AUTO" : "PTT";
            onChange(next);
          }}
          className="w-full appearance-none rounded-xl bg-sb-panel border border-sb-line px-3 py-1.5 pr-8 text-xs font-semibold text-sb-ink focus:outline-none focus:border-sb-pink/70 focus:ring-1 focus:ring-sb-pink/40 disabled:opacity-50 cursor-pointer"
        >
          <option value="PTT">กดค้างเพื่อพูด (PTT)</option>
          <option value="AUTO">อัตโนมัติ (0.5 วิ)</option>
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-sb-mute pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
      </div>
    </div>
  );
}
