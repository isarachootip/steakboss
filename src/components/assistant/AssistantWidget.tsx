"use client";

import { Suspense, useCallback, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Mic, Minus, X } from "lucide-react";
import type { AssistantPanelTab } from "@/domain/assistant-fab-state";
import {
  isVoiceCallActive,
  resolvePanelCloseAction,
  shouldHideAssistantWidget,
} from "@/domain/assistant-widget-policy";
import { useCart } from "@/components/store/CartProvider";
import { useVoiceAssistant } from "@/components/voice/VoiceAssistantProvider";
import { AssistantChatTab } from "./AssistantChatTab";
import { AssistantMiniCallBar } from "./AssistantMiniCallBar";
import { AssistantQueryAutoOpener } from "./AssistantQueryAutoOpener";
import { AssistantVoiceFab } from "./AssistantVoiceFab";
import { AssistantVoiceTab } from "./AssistantVoiceTab";

export function AssistantWidget({ lineOaUrl }: { lineOaUrl: string }) {
  const pathname = usePathname() ?? "/";
  const { drawerOpen } = useCart();
  const voice = useVoiceAssistant();
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AssistantPanelTab>("VOICE");
  const handleAutoOpen = useCallback((tab: AssistantPanelTab) => {
    setActiveTab(tab);
    setPanelOpen(true);
  }, []);

  const hidden = shouldHideAssistantWidget({
    pathname,
    cartDrawerOpen: drawerOpen,
    voiceStatus: voice.status,
  });
  if (hidden) return null;

  const callActive = isVoiceCallActive(voice.status);
  const closeAction = resolvePanelCloseAction(voice.status);
  const cartPackCount = voice.orderState.items.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  const showMiniBar = !panelOpen && callActive;

  return (
    <>
      <Suspense fallback={null}>
        <AssistantQueryAutoOpener onAutoOpen={handleAutoOpen} />
      </Suspense>
      <div className="fixed right-3 sm:right-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 flex items-center justify-end gap-2 max-w-[calc(100vw-1.5rem)]">
        {showMiniBar && (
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
            onFinishSpeaking={voice.finishSpeaking}
          />
        )}

        <AssistantVoiceFab
          panelOpen={panelOpen}
          activeTab={activeTab}
          voiceStatus={voice.status}
          talkMode={voice.talkMode}
          isPttHolding={voice.isPttHolding}
          isMuted={voice.isMuted}
          hideCaption={showMiniBar}
          onTogglePanel={() => setPanelOpen((open) => !open)}
          onStartCall={() => void voice.startCall()}
          onToggleMute={voice.toggleMute}
          onPttStart={voice.startPttHold}
          onPttEnd={voice.endPttHold}
        />
      </div>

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
              aria-label={
                closeAction === "MINIMIZE" ? "ย่อเป็นแถบคุยเสียง" : "ปิดหน้าต่าง"
              }
              title={
                closeAction === "MINIMIZE"
                  ? "ย่อเป็นแถบคุยเสียง (สายไม่หลุด)"
                  : "ปิดหน้าต่าง"
              }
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
