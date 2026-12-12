"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Mic, MicOff, RefreshCw, Volume2 } from "lucide-react";
import type { LiveTalkMode, LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";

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

  const isActive = props.status === "LISTENING" || props.status === "SPEAKING";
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
        <div
          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full shrink-0 grid place-items-center transition-transform duration-150 ${
            props.status === "SPEAKING"
              ? "bg-gradient-to-br from-amber-400 via-sb-pink to-rose-600 shadow-[0_0_28px_rgba(244,114,182,0.45)]"
              : isActive && !props.isMuted
                ? "bg-gradient-to-br from-emerald-500 to-teal-700 shadow-[0_0_24px_rgba(16,185,129,0.4)]"
                : "bg-sb-panel2 border border-sb-line"
          }`}
          style={{ transform: `scale(${scale.toFixed(3)})` }}
        >
          {props.status === "CONNECTING" || props.status === "SUBMITTING" ? (
            <Loader2 className="w-7 h-7 text-white animate-spin" />
          ) : props.status === "SPEAKING" ? (
            <Volume2 className="w-7 h-7 text-white animate-pulse" />
          ) : props.isMuted ? (
            <MicOff className="w-7 h-7 text-white/80" />
          ) : (
            <Mic className="w-7 h-7 text-white" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-sm sm:text-base text-sb-ink truncate">
              {meta.label}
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
