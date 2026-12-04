"use client";

import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useJessyLiveVoice } from "@/hooks/useJessyLiveVoice";
import { VoiceOrbPanel } from "./VoiceOrbPanel";
import { VoiceOrderSummaryCard } from "./VoiceOrderSummaryCard";
import { VoiceTranscriptFeed } from "./VoiceTranscriptFeed";

export function JessyVoiceRoom() {
  const voice = useJessyLiveVoice();

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-5">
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
            โทรสั่งสเต๊กกับ <span className="text-sb-pink">น้อง Jessy</span>
          </h1>
          <p className="text-xs sm:text-sm text-sb-mute mt-0.5">
            คุยเสียงสดแบบ Real-time เลือกเมนู คำนวณค่าส่งรถเย็น และยืนยันรับ QR พร้อมเพย์ได้ทันที
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11px] text-sb-mute bg-sb-panel2 px-3 py-1.5 rounded-full">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>สูงสุด 5 นาที/สาย · ตัดสายอัตโนมัติเมื่อเงียบ 60 วิ</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-4">
          <VoiceOrbPanel
            status={voice.status}
            talkMode={voice.talkMode}
            isPttHolding={voice.isPttHolding}
            remainingSec={voice.remainingSec}
            micLevel={voice.micLevel}
            isMuted={voice.isMuted}
            error={voice.error}
            activeModel={voice.sessionMeta?.model ?? null}
            onStart={() => void voice.startCall()}
            onEnd={() => voice.endCall("วางสายเรียบร้อยแล้วค่ะ")}
            onToggleMute={voice.toggleMute}
            onSetTalkMode={voice.setTalkMode}
            onPttStart={voice.startPttHold}
            onPttEnd={voice.endPttHold}
            onFinishSpeaking={voice.finishSpeaking}
          />
          <VoiceTranscriptFeed items={voice.transcript} />
        </div>

        <div className="lg:col-span-5">
          <VoiceOrderSummaryCard
            orderState={voice.orderState}
            quote={voice.quote}
            catalog={voice.sessionMeta?.catalog ?? []}
            savedAddress={voice.sessionMeta?.savedAddress ?? null}
            createdOrder={voice.createdOrder}
            isSubmitting={voice.status === "SUBMITTING"}
            onUseSavedAddress={() => void voice.applySavedAddressManual()}
            onConfirmManual={() => void voice.submitOrderManual()}
          />
        </div>
      </div>
    </div>
  );
}
