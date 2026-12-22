"use client";

import { CheckCircle2, ShieldAlert, Sparkles } from "lucide-react";
import type { SlipVerifyMode } from "@/domain/slip-verifier";

export interface SlipEngineStatusInfo {
  activeEngine: string;
  hasGeminiKey: boolean;
  geminiModel: string;
  hasExternalApi: boolean;
  envProvider: string;
}

export function SlipVerifySettingsCard({
  mode,
  engineInfo,
  isOwner,
  onChangeMode,
}: {
  mode: SlipVerifyMode;
  engineInfo: SlipEngineStatusInfo;
  isOwner: boolean;
  onChangeMode: (next: SlipVerifyMode) => void;
}) {
  const effectiveEngine =
    mode === "MANUAL"
      ? "manual"
      : engineInfo.hasExternalApi &&
          !["", "manual", "sandbox", "auto", "gemini"].includes(engineInfo.envProvider)
        ? engineInfo.envProvider
        : engineInfo.hasGeminiKey
          ? "gemini"
          : "manual";

  const engineLabel =
    effectiveEngine === "gemini"
      ? `Gemini Vision AI (${engineInfo.geminiModel})`
      : effectiveEngine === "manual"
        ? "ตรวจด้วยมือ (Manual)"
        : `Slip API (${effectiveEngine.toUpperCase()})`;

  return (
    <div className="sb-panel space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-sb-pink2" />
          <h2 className="font-display font-bold text-lg">ระบบตรวจสลิปอัตโนมัติ (PromptPay)</h2>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-bold ${
            effectiveEngine === "manual"
              ? "bg-amber-950/60 text-amber-300 border border-amber-500/40"
              : "bg-emerald-950/60 text-emerald-300 border border-emerald-500/40"
          }`}
        >
          เครื่องมือที่ทำงานอยู่: {engineLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
        <button
          type="button"
          disabled={!isOwner}
          onClick={() => onChangeMode("AUTO")}
          className={`text-left rounded-xl border p-3.5 transition ${
            mode === "AUTO"
              ? "border-sb-pink bg-sb-panel2"
              : "border-sb-line bg-transparent opacity-75 hover:opacity-100"
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className={`w-4 h-4 ${mode === "AUTO" ? "text-emerald-400" : "text-sb-mute"}`} />
            <span>ตรวจและอนุมัติอัตโนมัติ (แนะนำ)</span>
          </div>
          <p className="text-xs text-sb-mute mt-1">
            ตรวจยอดโอนตรง + บัญชีผู้รับตรง + วัน-เวลาโอนใกล้เคียงออเดอร์ + กันสลิปซ้ำ ถ้าผ่านเปลี่ยนเป็น &quot;ชำระเงินแล้ว&quot; และตัดสต็อกทันที (ถ้าภาพไม่ชัดค่อยส่งต่อแอดมิน)
          </p>
        </button>

        <button
          type="button"
          disabled={!isOwner}
          onClick={() => onChangeMode("MANUAL")}
          className={`text-left rounded-xl border p-3.5 transition ${
            mode === "MANUAL"
              ? "border-amber-400 bg-sb-panel2"
              : "border-sb-line bg-transparent opacity-75 hover:opacity-100"
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            <ShieldAlert className={`w-4 h-4 ${mode === "MANUAL" ? "text-amber-400" : "text-sb-mute"}`} />
            <span>รอแอดมินตรวจสอบทุกใบ (Manual)</span>
          </div>
          <p className="text-xs text-sb-mute mt-1">
            ไม่ตัดสต็อกอัตโนมัติ ลูกค้าแนบสลิปแล้วจะเข้าสถานะ &quot;รอตรวจสอบสลิป&quot; เพื่อให้แอดมินกดอนุมัติเองทุกออเดอร์
          </p>
        </button>
      </div>

      {mode === "AUTO" && effectiveEngine === "manual" && (
        <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-lg px-3 py-2">
          หมายเหตุ: ยังไม่ได้ตั้งค่า GEMINI_API_KEY หรือ SLIP_VERIFY_API_KEY บนเซิร์ฟเวอร์ ระบบจึงยังส่งต่อให้แอดมินตรวจสอบอยู่
        </p>
      )}
    </div>
  );
}
