"use client";

import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { getAllVoiceOrderableCatalog } from "@/domain/voice-menu-mask";
import { useVoiceAssistant } from "./VoiceAssistantProvider";
import { VoiceBottomActionDock } from "./VoiceBottomActionDock";
import { VoiceOrbPanel } from "./VoiceOrbPanel";
import { VoiceOrderSummaryCard } from "./VoiceOrderSummaryCard";
import { VoiceTranscriptFeed } from "./VoiceTranscriptFeed";

export function JessyVoiceRoom() {
  const voice = useVoiceAssistant();

  return (
    <div className="max-w-5xl mx-auto px-4 py-5 sm:py-7 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sb-mute hover:text-sb-ink mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>กลับหน้าร้าน SteakBoss</span>
          </Link>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-sb-ink">
            สั่งสเต๊กกับ <span className="text-sb-pink">น้อง Jessy</span>
          </h1>
          <p className="text-xs sm:text-sm text-sb-mute mt-0.5">
            คุยเสียงสดหรือพิมพ์ข้อความสลับกันได้ในสายเดียว คำนวณค่าส่งรถเย็นและรับ QR พร้อมเพย์ทันที
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11px] text-sb-mute bg-sb-panel2 px-3 py-1.5 rounded-full">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>สูงสุด 10 นาที/สาย · ตัดสายอัตโนมัติเมื่อเงียบ 60 วิ</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 flex flex-col gap-3.5">
          <VoiceOrbPanel
            status={voice.status}
            talkMode={voice.talkMode}
            isPttHolding={voice.isPttHolding}
            remainingSec={voice.remainingSec}
            micLevel={voice.micLevel}
            isMuted={voice.isMuted}
            error={voice.error}
            activeModel={voice.sessionMeta?.model ?? null}
            onRefreshSession={voice.refreshSession}
          />
          <VoiceTranscriptFeed items={voice.transcript} />
          <VoiceBottomActionDock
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

        <div className="lg:col-span-5">
          <VoiceOrderSummaryCard
            orderState={voice.orderState}
            quote={voice.quote}
            catalog={getAllVoiceOrderableCatalog(voice.sessionMeta)}
            savedAddress={voice.sessionMeta?.savedAddress ?? null}
            createdOrder={voice.createdOrder}
            orderProgress={voice.orderProgress}
            isSubmitting={voice.status === "SUBMITTING"}
            onUseSavedAddress={() => void voice.applySavedAddressManual()}
            onConfirmManual={() => void voice.submitOrderManual()}
            onSubmitMissingInfo={voice.submitMissingInfoAndOrder}
          />
        </div>
      </div>
    </div>
  );
}
