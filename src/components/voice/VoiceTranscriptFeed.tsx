"use client";

import { useEffect, useRef } from "react";
import type { LiveTranscriptItem } from "@/hooks/useJessyLiveVoice";

export function VoiceTranscriptFeed({ items }: { items: LiveTranscriptItem[] }) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const lastText = items[items.length - 1]?.text ?? "";
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [items.length, lastText]);

  return (
    <section className="sb-panel p-4 space-y-2.5">
      <h3 className="font-display font-bold text-sm text-sb-ink">คำบรรยายสนทนาสด</h3>
      <div className="max-h-56 overflow-y-auto space-y-2 pr-1 text-xs sm:text-sm">
        {items.length === 0 ? (
          <p className="text-sb-mute text-xs">
            ข้อความสนทนาจะแสดงที่นี่แบบ Real-time เมื่อเริ่มสายคุยค่ะ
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
                    : "bg-transparent text-sb-mute text-center text-xs py-1"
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
        <div ref={bottomRef} />
      </div>
    </section>
  );
}
