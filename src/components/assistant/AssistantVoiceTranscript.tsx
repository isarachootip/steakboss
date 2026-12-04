"use client";

import { useEffect, useRef } from "react";
import type { LiveTranscriptItem } from "@/hooks/useJessyLiveVoice";

export function AssistantVoiceTranscript({
  items,
  active,
}: {
  items: LiveTranscriptItem[];
  active: boolean;
}) {
  const endRef = useRef<HTMLDivElement | null>(null);
  const lastText = items[items.length - 1]?.text ?? "";

  useEffect(() => {
    if (active) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [items.length, lastText, active]);

  return (
    <div className="flex-1 min-h-[100px] overflow-y-auto px-3.5 py-2.5 space-y-2 text-xs">
      {items.length === 0 ? (
        <p className="text-sb-mute text-center py-6">
          เลือกโหมดอัตโนมัติ หรือกดค้างเพื่อพูด (PTT) ด้านล่าง แล้วกดเริ่มคุยได้เลยค่ะ 🥩
        </p>
      ) : (
        items.map((item) => (
          <div
            key={item.id}
            className={`rounded-xl px-3 py-2 leading-relaxed ${
              item.speaker === "USER"
                ? "bg-sb-pink/15 text-sb-ink ml-6"
                : item.speaker === "JESSY"
                  ? "bg-sb-panel2 text-sb-ink mr-6"
                  : "bg-transparent text-sb-mute text-center text-[11px] py-0.5"
            }`}
          >
            {item.speaker !== "SYSTEM" && (
              <span className="block text-[10px] font-bold opacity-75 mb-0.5">
                {item.speaker === "USER" ? "คุณ" : "น้อง Jessy"}
              </span>
            )}
            <span>{item.text}</span>
          </div>
        ))
      )}
      <div ref={endRef} />
    </div>
  );
}
