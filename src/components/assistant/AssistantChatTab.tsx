"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";

interface ChatMsg {
  id?: string;
  sender: "CUSTOMER" | "BOT" | "ADMIN";
  content: string;
}

const QUICK_REPLIES = ["โปรโมชันวันนี้", "แนะนำเมนูหน่อย", "ค่าส่งเท่าไหร่", "วิธีปรุง", "สายคลีนกินอะไรดี", "คุยแอดมิน"];

const INITIAL_BOT_MESSAGE: ChatMsg = {
  sender: "BOT",
  content:
    "สวัสดีครับ ผมบอสบอท ผู้ช่วยร้าน Steakboss\nถามเรื่องเมนู ค่าส่ง ติดตามพัสดุ หรือพิมพ์ \"คุยแอดมิน\" เพื่อติดต่อทีมงานได้เลยครับ",
};

export function AssistantChatTab({ active, lineOaUrl }: { active: boolean; lineOaUrl: string }) {
  const [mode, setMode] = useState<"BOT" | "HUMAN">("BOT");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([INITIAL_BOT_MESSAGE]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let id = localStorage.getItem("sb-chat-sid");
    if (!id) {
      id = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem("sb-chat-sid", id);
    }
    setSessionId(id);
  }, []);

  useEffect(() => {
    if (!active || !sessionId) return;
    fetch(`/api/chat/web?sessionId=${encodeURIComponent(sessionId)}`)
      .then((r) => r.json())
      .then((data: { mode?: "BOT" | "HUMAN"; messages?: ChatMsg[] }) => {
        if (data.mode) setMode(data.mode);
        if (data.messages && data.messages.length > 0) {
          setMessages(data.messages);
        }
      })
      .catch(() => {});
  }, [active, sessionId]);

  useEffect(() => {
    if (active) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, active]);

  async function sendText(text: string) {
    const clean = text.trim();
    if (!clean || busy || !sessionId) return;
    setBusy(true);
    setInput("");
    setMessages((prev) => [...prev, { sender: "CUSTOMER", content: clean }]);

    try {
      const signal =
        typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(15_000)
          : undefined;
      const res = await fetch("/api/chat/web", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: clean }),
        ...(signal ? { signal } : {}),
      });
      const data = (await res.json()) as { mode?: "BOT" | "HUMAN"; reply?: string | null };
      if (data.mode) setMode(data.mode);
      if (data.reply) setMessages((prev) => [...prev, { sender: "BOT", content: data.reply! }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: "BOT", content: "ขออภัย ระบบตอบช้าหรือเชื่อมต่อขัดข้องชั่วคราว กรุณาลองส่งอีกครั้งครับ" },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function resumeBotMode() {
    if (!sessionId || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/chat/web", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, mode: "BOT" }),
      });
      const data = (await res.json()) as { mode?: "BOT" | "HUMAN"; reply?: string };
      if (data.mode) setMode(data.mode);
      if (data.reply) setMessages((prev) => [...prev, { sender: "BOT", content: data.reply! }]);
    } catch { /* ignore transient error */ } finally {
      setBusy(false);
    }
  }

  return (
    <div className={active ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-sb-line/70 bg-sb-panel2/50">
        <p className="text-[11px] text-sb-mute truncate">
          {mode === "HUMAN" ? "🟢 โหมดแอดมินดูแลต่อ (บอทหยุดพัก)" : "บอสบอท · ผู้ช่วยอัตโนมัติ + เชื่อม LINE OA"}
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          {mode === "HUMAN" && (
            <button
              type="button"
              onClick={() => void resumeBotMode()}
              disabled={busy}
              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-sb-pink text-sb-pink hover:bg-sb-pink/10"
            >
              กลับไปคุยกับบอท
            </button>
          )}
          {lineOaUrl && (
            <a
              href={lineOaUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#06C755] text-white hover:brightness-110"
            >
              LINE OA
            </a>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
        {messages.map((m, idx) => (
          <div
            key={m.id ?? idx}
            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
              m.sender === "CUSTOMER"
                ? "ml-auto bg-sb-pink text-[#1a1205] rounded-br-sm"
                : m.sender === "ADMIN"
                  ? "bg-emerald-950 border border-emerald-700/50 text-emerald-100 rounded-bl-sm"
                  : "bg-sb-panel2 text-sb-ink rounded-bl-sm"
            }`}
          >
            {m.sender === "ADMIN" && (
              <span className="block text-[11px] font-bold text-emerald-400 mb-0.5">
                แอดมินร้าน
              </span>
            )}
            {m.content}
          </div>
        ))}
        {busy && (
          <div className="max-w-[70%] rounded-2xl px-3.5 py-2 text-xs bg-sb-panel2 text-sb-mute rounded-bl-sm animate-pulse">
            บอสบอทกำลังพิมพ์...
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar px-3 pb-2">
        {QUICK_REPLIES.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void sendText(q)}
            className="shrink-0 text-xs px-3 py-1.5 rounded-full border border-sb-line hover:bg-sb-panel2"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendText(input);
        }}
        className="flex gap-2 p-2.5 border-t border-sb-line"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="พิมพ์ถามเมนู / ค่าส่ง / เลขพัสดุ..."
          className="sb-input min-w-0 flex-1 min-h-[40px] py-2 text-base sm:text-sm"
        />
        <button type="submit" disabled={busy} className="sb-btn shrink-0 min-h-[40px] px-3.5">
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
