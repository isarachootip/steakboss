"use client";

import { useState } from "react";
import { SendHorizontal } from "lucide-react";
import { isVoiceCallConversing } from "@/domain/assistant-widget-policy";
import type { LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";

export function VoiceTextInputBar({
  status,
  compact = false,
  onSendText,
}: {
  status: LiveVoiceStatus;
  compact?: boolean;
  onSendText: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const isBusy = status === "CONNECTING" || status === "SUBMITTING";
  const isActive = isVoiceCallConversing(status);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || isBusy) return;
    setText("");
    onSendText(clean);
  }

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-1.5">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={isBusy}
          placeholder={
            isActive
              ? "พิมพ์ชื่อเมนู จำนวน เบอร์โทร หรือที่อยู่ส่งให้น้อง Jessy..."
              : "พิมพ์ข้อความเพื่อเริ่มคุยกับน้อง Jessy ได้เลยค่ะ..."
          }
          className={`sb-input min-w-0 flex-1 ${
            compact ? "min-h-[38px] py-1.5 text-xs" : "min-h-[44px] py-2 text-sm"
          }`}
        />
        <button
          type="submit"
          disabled={isBusy || !text.trim()}
          aria-label="ส่งข้อความให้น้อง Jessy"
          className={`sb-btn shrink-0 disabled:opacity-50 ${
            compact ? "min-h-[38px] px-3 text-xs" : "min-h-[44px] px-4 text-sm"
          }`}
        >
          <SendHorizontal className="w-4 h-4" />
          {!compact && <span>ส่ง</span>}
        </button>
      </div>
      {!compact && (
        <p className="text-[11px] text-sb-mute">
          {isActive
            ? "ข้อความที่พิมพ์จะส่งเข้าสายคุยปัจจุบันโดยตรง พร้อมเก็บตะกร้าต่อเนื่อง สลับกลับมาพูดได้ทุกเมื่อค่ะ"
            : "กดส่งข้อความเพื่อเปิดสายและให้น้อง Jessy ตอบกลับทันทีได้เลยค่ะ"}
        </p>
      )}
    </form>
  );
}
