"use client";

import { useEffect, useRef } from "react";
import { MessageSquareText } from "lucide-react";
import type { LiveTranscriptItem } from "@/hooks/useJessyLiveVoice";

export function VoiceTranscriptFeed({ items }: { items: LiveTranscriptItem[] }) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const lastText = items[items.length - 1]?.text ?? "";
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [items.length, lastText]);

  return (
    <section className="sb-panel p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-sb-line/60 pb-2.5">
        <h3 className="font-display font-bold text-sm sm:text-base text-sb-ink inline-flex items-center gap-1.5">
          <MessageSquareText className="w-4 h-4 text-sb-pink" />
          <span>การสนทนาสดกับน้อง Jessy</span>
        </h3>
        <span className="text-[11px] text-sb-mute">พูดหรือสลับเป็นพิมพ์ด้านล่างได้ทันที</span>
      </div>

      <div className="min-h-[260px] max-h-[420px] overflow-y-auto space-y-2.5 pr-1 text-xs sm:text-sm">
        {items.length === 0 ? (
          <div className="h-[240px] flex flex-col items-center justify-center text-center text-sb-mute px-4 space-y-1.5">
            <p className="font-semibold text-sb-ink/80">พร้อมรับออเดอร์แล้วค่ะ 🥩</p>
            <p className="text-xs max-w-sm">
              กดปุ่มพูดด้านล่างสุด หรือสลับเป็นโหมดพิมพ์ (Key) เพื่อสั่งสเต๊กได้เลย ข้อความสนทนาจะแสดงที่นี่แบบ Real-time ค่ะ
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                item.speaker === "USER"
                  ? "bg-sb-pink/20 text-sb-ink ml-8 rounded-br-sm"
                  : item.speaker === "JESSY"
                    ? "bg-sb-panel2 text-sb-ink mr-8 rounded-bl-sm"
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
