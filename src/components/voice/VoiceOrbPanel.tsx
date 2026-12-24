"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { isVoiceCallConversing } from "@/domain/assistant-widget-policy";
import type { LiveTalkMode, LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";
import { VoiceMicOrb } from "./VoiceMicOrb";

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.max(0, totalSeconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const STATUS_META: Record<LiveVoiceStatus, { label: string; sub: string }> = {
  IDLE: {
    label: "พร้อมคุยเสียงสดกับน้อง Jessy",
    sub: "กดเริ่มคุยด้านล่าง หรือสลับเป็นโหมดพิมพ์ (Key) เพื่อส่งข้อความได้เลยค่ะ",
  },
  CONNECTING: {
    label: "กำลังต่อสายหาน้อง Jessy...",
    sub: "กรุณากดอนุญาตใช้ไมโครโฟนหากเบราว์เซอร์สอบถามค่ะ",
  },
  LISTENING: {
    label: "น้อง Jessy กำลังฟังอยู่ค่ะ...",
    sub: "พูดจบเงียบ 0.5 วิ น้อง Jessy จะตอบทันที หรือพิมพ์ข้อความส่งเข้าสายก็ได้ค่ะ",
  },
  THINKING: {
    label: "น้อง Jessy กำลังตรวจสอบ...",
    sub: "กำลังประมวลผลคำสั่งและเตรียมตอบกลับให้ค่ะ",
  },
  SPEAKING: {
    label: "น้อง Jessy กำลังพูด...",
    sub: "สามารถพูดแทรกหรือพิมพ์แก้ไขรายการได้ทันทีค่ะ",
  },
  SUBMITTING: {
    label: "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่...",
    sub: "กำลังบันทึกออเดอร์และสร้าง QR พร้อมเพย์ให้ค่ะ",
  },
  ORDERED: {
    label: "เปิดออเดอร์เรียบร้อยแล้วค่ะ 🎉",
    sub: "กดปุ่มด้านข้างเพื่อสแกน QR ชำระเงิน หรือเช็กการ์ด QR ในแชท LINE ได้เลยค่ะ",
  },
  ERROR: {
    label: "การเชื่อมต่อขัดข้อง",
    sub: "ตรวจสอบข้อความด้านล่าง แล้วลองกดเริ่มคุยใหม่อีกครั้งค่ะ",
  },
};

export function VoiceOrbPanel(props: {
  status: LiveVoiceStatus;
  talkMode: LiveTalkMode;
  isPttHolding: boolean;
  remainingSec: number;
  micLevel: number;
  isMuted: boolean;
  error: string | null;
  activeModel?: string | null;
  onRefreshSession?: () => void;
}) {
  const [isLineIab, setIsLineIab] = useState(false);
  const [externalUrl, setExternalUrl] = useState("");

  useEffect(() => {
    setIsLineIab(/\bLine\//i.test(navigator.userAgent));
    const url = new URL(window.location.href);
    url.searchParams.set("openExternalBrowser", "1");
    setExternalUrl(url.toString());
  }, []);

  const isActive = isVoiceCallConversing(props.status);
  const isBusySpinner = props.status === "THINKING" || props.status === "SUBMITTING";
  const isLowTime = isActive && props.remainingSec <= 30;
  const scale =
    props.status === "SPEAKING"
      ? 1.08
      : props.status === "LISTENING"
        ? 1 + props.micLevel * 0.16
        : 1;
  const meta = STATUS_META[props.status];
  const micPercent = Math.round(Math.min(100, props.micLevel * 100));
  const showExternalHint =
    Boolean(externalUrl) &&
    (isLineIab || Boolean(props.error && /Permission|ไมโครโฟน/i.test(props.error)));
  const pttHint =
    props.status === "LISTENING" && props.talkMode === "PTT"
      ? props.isPttHolding
        ? "กำลังส่งเสียงให้น้อง Jessy... ปล่อยมือเมื่อพูดจบได้เลยค่ะ"
        : "โหมดกดค้าง: กดปุ่มสีส้มด้านล่างค้างไว้ตอนพูด หรือสลับไปโหมดพิมพ์ได้ค่ะ"
      : meta.sub;

  return (
    <section className="sb-panel p-4 space-y-3">
      <div className="flex items-center gap-3.5">
        <VoiceMicOrb
          status={props.status}
          isMuted={props.isMuted}
          size="md"
          scale={scale}
        />

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-sm sm:text-base text-sb-ink truncate inline-flex items-center gap-1.5">
              {isBusySpinner && <Loader2 className="w-4 h-4 animate-spin text-sb-gold2 shrink-0" />}
              <span className="truncate">{meta.label}</span>
            </h2>
            {isActive && (
              <div className="flex items-center gap-1.5 shrink-0">
                {props.onRefreshSession && (
                  <button
                    type="button"
                    onClick={props.onRefreshSession}
                    title="รีเฟรชสายคุยโดยเก็บตะกร้าเดิมไว้"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sb-panel2 hover:bg-sb-line text-sb-mute hover:text-sb-ink border border-sb-line"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span className="hidden sm:inline">รีเฟรชสาย</span>
                  </button>
                )}
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold ${
                    isLowTime
                      ? "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                      : "bg-sb-panel2 text-sb-ink"
                  }`}
                >
                  เหลือ {formatClock(props.remainingSec)}
                </span>
              </div>
            )}
          </div>
          <p className="text-xs text-sb-mute leading-snug">{pttHint}</p>
          <div className="flex items-center justify-between gap-2 text-[11px] text-sb-mute pt-0.5">
            <span className="inline-flex items-center gap-1.5 truncate">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isActive ? "bg-emerald-400 animate-pulse" : "bg-sb-line"
                }`}
              />
              <span className="truncate">
                น้อง Jessy{props.activeModel ? ` · ${props.activeModel}` : " · Aoede"}
              </span>
            </span>
            {isActive && (
              <span className="shrink-0">
                {props.isMuted ? "ปิดไมค์อยู่" : `ไมค์ ${micPercent}%`}
              </span>
            )}
          </div>
          {isActive && (
            <div className="h-1.5 w-full rounded-full bg-sb-panel2 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-75"
                style={{ width: `${props.isMuted ? 0 : micPercent}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {isLowTime && (
        <p className="text-xs font-semibold text-amber-300">
          ใกล้ครบ 10 นาทีแล้วค่ะ พูดหรือพิมพ์ยืนยันสั่งซื้อได้เลยนะคะ
        </p>
      )}
      {props.error && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2 leading-relaxed">
          {props.error}
        </p>
      )}
      {showExternalHint && (
        <a
          href={externalUrl}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-semibold hover:bg-amber-500/25"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>เปิดใน Chrome / Safari (แก้ LINE บล็อกไมค์)</span>
        </a>
      )}
    </section>
  );
}
