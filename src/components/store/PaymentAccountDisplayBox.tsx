"use client";

import { useState } from "react";
import { Building2, Check, Copy } from "lucide-react";
import { formatBaht } from "@/lib/format";
import type { PaymentAccountInfo } from "@/domain/payment-account";

interface PaymentAccountDisplayBoxProps {
  totalBaht: number;
  promptpayId: string;
  promptpayName: string;
  paymentAccount?: PaymentAccountInfo | null;
  qrDataUrl: string | null;
  compact?: boolean;
}

export function PaymentAccountDisplayBox({
  totalBaht,
  promptpayId,
  promptpayName,
  paymentAccount,
  qrDataUrl,
  compact = false,
}: PaymentAccountDisplayBoxProps) {
  const [copied, setCopied] = useState(false);
  const isBank = paymentAccount?.type === "BANK";
  const accountNumber = paymentAccount?.accountNumber || promptpayId;
  const accountName = paymentAccount?.accountName || promptpayName;
  const bankName = paymentAccount?.bankName || "";

  function copyNumber() {
    if (!accountNumber) return;
    navigator.clipboard?.writeText(accountNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className={compact ? "space-y-2 text-center" : "sb-panel text-center space-y-3"}>
      <h2 className={compact ? "font-display font-bold text-base" : "font-display font-bold text-xl"}>
        {isBank ? "โอนชำระเข้าบัญชีธนาคาร" : "สแกน QR พร้อมเพย์"}
      </h2>
      <p className="text-xs text-sb-mute">
        {isBank
          ? `ยอดโอน ${formatBaht(totalBaht)}`
          : `ยอดเงิน ${formatBaht(totalBaht)} ถูกฝังใน QR Code แล้ว`}
      </p>

      {qrDataUrl && (
        <div className="bg-white p-3 rounded-2xl inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrDataUrl} alt={isBank ? "Bank QR" : "PromptPay QR"} className="w-56 h-56 object-contain" />
        </div>
      )}

      {isBank && (
        <div className="rounded-xl bg-sb-panel2 border border-amber-500/40 p-3 space-y-1.5 text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200">
            <Building2 className="w-4 h-4" />
            <span>{bankName || "บัญชีธนาคาร"}</span>
          </div>
          <p className="font-mono text-lg font-extrabold text-sb-ink tracking-wide">
            {accountNumber}
          </p>
          <p className="text-sm font-semibold text-sb-ink">{accountName}</p>
        </div>
      )}

      {!isBank && (
        <div className="space-y-0.5">
          <p className="text-sm font-semibold">{accountName}</p>
          <p className="text-xs text-sb-mute font-mono">พร้อมเพย์: {accountNumber}</p>
        </div>
      )}

      <div className="flex justify-center">
        <button
          type="button"
          onClick={copyNumber}
          className="sb-btn-dark px-3 min-h-[32px] text-xs"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-sb-ok" /> คัดลอกแล้ว
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" /> {isBank ? "คัดลอกเลขบัญชี" : "คัดลอกเลขพร้อมเพย์"}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
