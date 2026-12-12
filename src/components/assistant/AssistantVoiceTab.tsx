"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Loader2, MessageCircle, Mic, MicOff, RefreshCw, Volume2 } from "lucide-react";
import { mapVoiceItemsToCartInputs } from "@/domain/assistant-widget-policy";
import { useCart } from "@/components/store/CartProvider";
import { useVoiceAssistant } from "@/components/voice/VoiceAssistantProvider";
import type { LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";
import { AssistantVoiceCartBar } from "./AssistantVoiceCartBar";
import { AssistantVoiceDock } from "./AssistantVoiceDock";
import { AssistantVoiceTranscript } from "./AssistantVoiceTranscript";

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.max(0, totalSeconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const SHORT_STATUS: Record<LiveVoiceStatus, string> = {
  IDLE: "พร้อมคุยเสียงสดกับน้อง Jessy",
  CONNECTING: "กำลังต่อสายหาน้อง Jessy...",
  LISTENING: "น้อง Jessy กำลังฟังอยู่ค่ะ...",
  SPEAKING: "น้อง Jessy กำลังพูด...",
  SUBMITTING: "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่...",
  ORDERED: "เปิดออเดอร์เรียบร้อยแล้วค่ะ 🎉",
  ERROR: "การเชื่อมต่อไมค์ขัดข้อง",
};

export function AssistantVoiceTab({
  active,
  onSwitchToChat,
  onClosePanel,
}: {
  active: boolean;
  onSwitchToChat: () => void;
  onClosePanel: () => void;
}) {
  const voice = useVoiceAssistant();
  const { addItem } = useCart();
  const [isLineIab, setIsLineIab] = useState(false);
  const [externalUrl, setExternalUrl] = useState("");

  useEffect(() => {
    setIsLineIab(/\bLine\//i.test(navigator.userAgent));
    const url = new URL(window.location.href);
    url.searchParams.set("openExternalBrowser", "1");
    setExternalUrl(url.toString());
  }, []);

  const isActive = voice.status === "LISTENING" || voice.status === "SPEAKING";
  const isLowTime = isActive && voice.remainingSec <= 30;
  const micPercent = Math.round(Math.min(100, voice.micLevel * 100));
  const showFallbackBanner =
    isLineIab || Boolean(voice.error && /Permission|ไมโครโฟน|NotAllowed/i.test(voice.error));

  function handleTransferToMainCart() {
    const mapped = mapVoiceItemsToCartInputs(
      voice.orderState.items,
      voice.sessionMeta?.catalog ?? []
    );
    for (const entry of mapped) {
      addItem(entry.input, entry.quantity);
    }
  }

  return (
    <div className={active ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
      <AssistantVoiceCartBar
        orderState={voice.orderState}
        quote={voice.quote}
        catalog={voice.sessionMeta?.catalog ?? []}
        savedAddress={voice.sessionMeta?.savedAddress ?? null}
        createdOrder={voice.createdOrder}
        isSubmitting={voice.status === "SUBMITTING"}
        onUseSavedAddress={() => void voice.applySavedAddressManual()}
        onConfirmManual={() => void voice.submitOrderManual()}
        onTransferToMainCart={handleTransferToMainCart}
        onNavigateAway={onClosePanel}
      />

      <div className="px-3.5 pt-3 pb-2 flex items-center gap-3 border-b border-sb-line/60">
        <div
          className={`w-14 h-14 rounded-full shrink-0 grid place-items-center transition-transform duration-150 ${
            voice.status === "SPEAKING"
              ? "bg-gradient-to-br from-amber-400 via-sb-pink to-rose-600 shadow-[0_0_24px_rgba(244,114,182,0.45)] scale-105"
              : isActive && !voice.isMuted
                ? "bg-gradient-to-br from-emerald-500 to-teal-700 shadow-[0_0_20px_rgba(16,185,129,0.4)]"
                : "bg-sb-panel2 border border-sb-line"
          }`}
        >
          {voice.status === "CONNECTING" || voice.status === "SUBMITTING" ? (
            <Loader2 className="w-6 h-6 text-white animate-spin" />
          ) : voice.status === "SPEAKING" ? (
            <Volume2 className="w-6 h-6 text-white animate-pulse" />
          ) : voice.isMuted ? (
            <MicOff className="w-6 h-6 text-white/80" />
          ) : (
            <Mic className="w-6 h-6 text-white" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-sb-ink truncate">{SHORT_STATUS[voice.status]}</p>
            {isActive && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={voice.refreshSession}
                  title="รีเฟรชสายคุยโดยเก็บตะกร้าเดิมไว้"
                  aria-label="รีเฟรชสายคุย"
                  className="p-1 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-mute hover:text-sb-ink"
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                    isLowTime
                      ? "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                      : "bg-sb-panel2 text-sb-ink"
                  }`}
                >
                  {formatClock(voice.remainingSec)}
                </span>
              </div>
            )}
          </div>
          {isActive ? (
            <div className="h-1.5 w-full rounded-full bg-sb-panel2 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-75"
                style={{ width: `${voice.isMuted ? 0 : micPercent}%` }}
              />
            </div>
          ) : (
            <p className="text-[11px] text-sb-mute leading-snug">
              ย่อหน้าต่างระหว่างโทรได้ เพื่อเลื่อนดูรูปเมนูพร้อมกดค้างพูดค่ะ
            </p>
          )}
        </div>
      </div>

      {voice.error && (
        <div className="mx-3 mt-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 leading-relaxed">
          {voice.error}
        </div>
      )}

      {showFallbackBanner && (
        <div className="mx-3 mt-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 space-y-2 text-xs">
          <p className="text-amber-200 leading-snug">
            หากเบราว์เซอร์บล็อกไมโครโฟน (เช่น ใน LINE) สามารถเปิดใน Chrome/Safari หรือสลับไปพิมพ์แชทได้ทันทีค่ะ
          </p>
          <div className="flex flex-wrap gap-1.5">
            {externalUrl && (
              <a
                href={externalUrl}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-100 font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>เปิดใน Chrome / Safari</span>
              </a>
            )}
            <button
              type="button"
              onClick={onSwitchToChat}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-ink font-semibold"
            >
              <MessageCircle className="w-3.5 h-3.5 text-sb-pink" />
              <span>สลับไปพิมพ์แชทแทน</span>
            </button>
          </div>
        </div>
      )}

      <AssistantVoiceTranscript items={voice.transcript} active={active} />

      <AssistantVoiceDock
        status={voice.status}
        talkMode={voice.talkMode}
        isPttHolding={voice.isPttHolding}
        isMuted={voice.isMuted}
        hasResumableSession={voice.hasResumableSession}
        onStart={() => void voice.startCall()}
        onEnd={() => voice.endCall("วางสายเรียบร้อยแล้วค่ะ")}
        onResetSession={voice.resetSession}
        onToggleMute={voice.toggleMute}
        onSetTalkMode={voice.setTalkMode}
        onPttStart={voice.startPttHold}
        onPttEnd={voice.endPttHold}
        onFinishSpeaking={voice.finishSpeaking}
        onSendText={(text) => void voice.sendTextMessage(text)}
      />
    </div>
  );
}
