"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Mic, Minus, X } from "lucide-react";
import {
  isVoiceCallActive,
  resolvePanelCloseAction,
  shouldHideAssistantWidget,
} from "@/domain/assistant-widget-policy";
import { useCart } from "@/components/store/CartProvider";
import { useVoiceAssistant } from "@/components/voice/VoiceAssistantProvider";
import { AssistantChatTab } from "./AssistantChatTab";
import { AssistantMiniCallBar } from "./AssistantMiniCallBar";
import { AssistantVoiceTab } from "./AssistantVoiceTab";

type AssistantTab = "VOICE" | "CHAT";

export function AssistantWidget({ lineOaUrl }: { lineOaUrl: string }) {
  const pathname = usePathname() ?? "/";
  const { drawerOpen } = useCart();
  const voice = useVoiceAssistant();
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AssistantTab>("VOICE");

  const hidden = shouldHideAssistantWidget({
    pathname,
    cartDrawerOpen: drawerOpen,
    voiceStatus: voice.status,
  });
  if (hidden) return null;

  const callActive = isVoiceCallActive(voice.status);
  const closeAction = resolvePanelCloseAction(voice.status);
  const cartPackCount = voice.orderState.items.reduce((sum, item) => sum + item.quantity, 0);

  if (!panelOpen && callActive) {
    return (
      <AssistantMiniCallBar
        status={voice.status}
        talkMode={voice.talkMode}
        isPttHolding={voice.isPttHolding}
        isMuted={voice.isMuted}
        remainingSec={voice.remainingSec}
        cartPackCount={cartPackCount}
        onExpand={() => {
          setActiveTab("VOICE");
          setPanelOpen(true);
        }}
        onEnd={() => voice.endCall("วางสายเรียบร้อยแล้วค่ะ")}
        onToggleMute={voice.toggleMute}
        onPttStart={voice.startPttHold}
        onPttEnd={voice.endPttHold}
        onFinishSpeaking={voice.finishSpeaking}
      />
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setPanelOpen((open) => !open)}
        className="fixed right-4 sm:right-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-sb-pink text-[#1a1205] shadow-2xl grid place-items-center hover:brightness-110 transition"
        aria-label={panelOpen ? "ปิดหน้าต่างผู้ช่วย" : "คุยเสียงกับน้อง Jessy หรือแชทบอสบอท"}
      >
        {panelOpen ? (
          closeAction === "MINIMIZE" ? (
            <Minus className="w-6 h-6" />
          ) : (
            <X className="w-6 h-6" />
          )
        ) : (
          <span className="relative grid place-items-center">
            <Mic className="w-6 h-6" />
            <span className="absolute -bottom-1.5 -right-2 w-4 h-4 rounded-full bg-sb-panel border border-sb-pink text-sb-pink2 grid place-items-center">
              <MessageCircle className="w-2.5 h-2.5" />
            </span>
          </span>
        )}
      </button>

      {panelOpen && (
        <section
          aria-label="ผู้ช่วยร้าน SteakBoss"
          className="fixed right-3 sm:right-4 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4.25rem)] z-40 w-[min(390px,calc(100vw-1.5rem))] h-[min(600px,calc(100dvh-7rem))] bg-sb-panel border border-sb-line rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="flex items-center gap-1.5 px-2.5 py-2 border-b border-sb-line bg-sb-panel2">
            <div className="flex-1 grid grid-cols-2 gap-1 rounded-full bg-sb-panel p-1 border border-sb-line/80 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab("VOICE")}
                className={`py-1.5 px-2.5 rounded-full inline-flex items-center justify-center gap-1.5 transition-colors ${
                  activeTab === "VOICE"
                    ? "bg-sb-pink text-[#1a1205]"
                    : "text-sb-mute hover:text-sb-ink"
                }`}
              >
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">น้อง Jessy</span>
                {callActive && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("CHAT")}
                className={`py-1.5 px-2.5 rounded-full inline-flex items-center justify-center gap-1.5 transition-colors ${
                  activeTab === "CHAT"
                    ? "bg-sb-pink text-[#1a1205]"
                    : "text-sb-mute hover:text-sb-ink"
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">แชทพิมพ์</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="w-8 h-8 rounded-full hover:bg-sb-line/60 text-sb-mute hover:text-sb-ink grid place-items-center shrink-0"
              aria-label={closeAction === "MINIMIZE" ? "ย่อเป็นแถบคุยเสียง" : "ปิดหน้าต่าง"}
              title={closeAction === "MINIMIZE" ? "ย่อเป็นแถบคุยเสียง (สายไม่หลุด)" : "ปิดหน้าต่าง"}
            >
              {closeAction === "MINIMIZE" ? (
                <Minus className="w-4 h-4" />
              ) : (
                <X className="w-4 h-4" />
              )}
            </button>
          </div>

          <AssistantVoiceTab
            active={activeTab === "VOICE"}
            onSwitchToChat={() => setActiveTab("CHAT")}
            onClosePanel={() => setPanelOpen(false)}
          />
          <AssistantChatTab active={activeTab === "CHAT"} lineOaUrl={lineOaUrl} />
        </section>
      )}
    </>
  );
}
