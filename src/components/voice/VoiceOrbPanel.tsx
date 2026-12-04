"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Mic, MicOff, PhoneCall, PhoneOff, Volume2 } from "lucide-react";
import type { LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.max(0, totalSeconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const STATUS_META: Record<LiveVoiceStatus, { label: string; sub: string }> = {
  IDLE: {
    label: "พร้อมคุยเสียงสดกับน้อง Jessy",
    sub: "กดปุ่มโทรด้านล่างแล้วพูดสั่งสเต๊กได้เลยค่ะ (รองรับทั้งส่งรถเย็นและรับเอง)",
  },
  CONNECTING: {
    label: "กำลังต่อสายหาน้อง Jessy...",
    sub: "กรุณากดอนุญาตใช้ไมโครโฟนหากเบราว์เซอร์สอบถามค่ะ",
  },
  LISTENING: {
    label: "น้อง Jessy กำลังฟังอยู่ค่ะ...",
    sub: "พูดชื่อเมนูและจำนวนได้เลย เช่น “ขอสั่งพอร์คชอป 2 ซอง”",
  },
  SPEAKING: {
    label: "น้อง Jessy กำลังพูด...",
    sub: "คุณสามารถพูดแทรกได้ทันทีหากต้องการแก้ไขรายการค่ะ",
  },
  SUBMITTING: {
    label: "กำลังยืนยันคำสั่งซื้อ...",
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
  remainingSec: number;
  micLevel: number;
  isMuted: boolean;
  error: string | null;
  activeModel?: string | null;
  onStart: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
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
      ? 1.12
      : props.status === "LISTENING"
        ? 1 + props.micLevel * 0.22
        : 1;
  const meta = STATUS_META[props.status];
  const micPercent = Math.round(Math.min(100, props.micLevel * 100));
  const showExternalHint =
    Boolean(externalUrl) &&
    (isLineIab || Boolean(props.error && /Permission|ไมโครโฟน/i.test(props.error)));

  return (
    <section className="sb-panel p-5 sm:p-6 flex flex-col items-center text-center space-y-4">
      <div className="w-full flex items-center justify-between gap-2 text-xs text-sb-mute">
        <span className="inline-flex items-center gap-1.5 font-semibold text-sb-ink truncate">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isActive ? "bg-emerald-400 animate-pulse" : "bg-sb-line"
            }`}
          />
          <span className="truncate">
            น้อง Jessy · เสียงสด{props.activeModel ? ` (${props.activeModel})` : " (Aoede)"}
          </span>
        </span>
        {isActive && (
          <span
            className={`px-2.5 py-0.5 rounded-full font-mono font-bold shrink-0 ${
              isLowTime
                ? "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                : "bg-sb-panel2 text-sb-ink"
            }`}
          >
            เหลือ {formatClock(props.remainingSec)}
          </span>
        )}
      </div>

      <div className="relative py-3">
        <div
          className={`w-32 h-32 sm:w-36 sm:h-36 rounded-full grid place-items-center transition-transform duration-150 ${
            props.status === "SPEAKING"
              ? "bg-gradient-to-br from-amber-400 via-sb-pink to-rose-600 shadow-[0_0_45px_rgba(244,114,182,0.45)]"
              : isActive
                ? "bg-gradient-to-br from-emerald-500 to-teal-700 shadow-[0_0_35px_rgba(16,185,129,0.4)]"
                : "bg-sb-panel2 border border-sb-line"
          }`}
          style={{ transform: `scale(${scale.toFixed(3)})` }}
        >
          {props.status === "CONNECTING" || props.status === "SUBMITTING" ? (
            <Loader2 className="w-11 h-11 text-white animate-spin" />
          ) : props.status === "SPEAKING" ? (
            <Volume2 className="w-12 h-12 text-white animate-pulse" />
          ) : props.isMuted ? (
            <MicOff className="w-11 h-11 text-white/80" />
          ) : (
            <Mic className="w-11 h-11 text-white" />
          )}
        </div>
      </div>

      {isActive && (
        <div className="w-full max-w-xs space-y-1">
          <div className="flex justify-between text-[11px] text-sb-mute">
            <span>ระดับเสียงไมโครโฟน</span>
            <span>{props.isMuted ? "ปิดไมค์อยู่" : `${micPercent}%`}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-sb-panel2 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-75"
              style={{ width: `${props.isMuted ? 0 : micPercent}%` }}
            />
          </div>
        </div>
      )}

      <div className="space-y-1 max-w-md">
        <h2 className="font-display font-bold text-lg sm:text-xl text-sb-ink">{meta.label}</h2>
        <p className="text-xs sm:text-sm text-sb-mute">{meta.sub}</p>
        {isLowTime && (
          <p className="text-xs font-semibold text-amber-300">
            ใกล้ครบ 5 นาทีแล้วค่ะ พูดยืนยันสั่งซื้อหรือกดปุ่มยืนยันบนจอได้เลยนะคะ
          </p>
        )}
        {props.error && (
          <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2 mt-2 text-left leading-relaxed">
            {props.error}
          </p>
        )}
      </div>

      {showExternalHint && (
        <a
          href={externalUrl}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-semibold hover:bg-amber-500/25"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>เปิดใน Chrome / Safari (แก้ LINE บล็อกไมค์)</span>
        </a>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {!isActive && props.status !== "CONNECTING" && props.status !== "SUBMITTING" ? (
          <button
            type="button"
            onClick={props.onStart}
            className="sb-btn px-6 py-3 text-sm sm:text-base font-bold"
          >
            <PhoneCall className="w-4 h-4" />
            <span>{props.status === "ORDERED" ? "เริ่มสั่งออเดอร์ใหม่" : "เริ่มคุยเสียงกับน้อง Jessy"}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={props.onToggleMute}
              disabled={!isActive}
              className="px-4 py-2.5 rounded-full bg-sb-panel2 hover:bg-sb-line text-sb-ink text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              {props.isMuted ? <MicOff className="w-4 h-4 text-rose-400" /> : <Mic className="w-4 h-4" />}
              <span>{props.isMuted ? "เปิดไมค์" : "ปิดไมค์ชั่วคราว"}</span>
            </button>
            <button
              type="button"
              onClick={props.onEnd}
              className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold inline-flex items-center gap-2"
            >
              <PhoneOff className="w-4 h-4" />
              <span>วางสาย</span>
            </button>
          </>
        )}
      </div>
    </section>
  );
}
