"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  QrCode,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { formatBaht } from "@/lib/format";
import type { SaDashboardDto } from "./sa-portal-types";

export function SaQuotaCard({ data }: { data: SaDashboardDto }) {
  const [copied, setCopied] = useState(false);

  async function copyReferral() {
    await navigator.clipboard.writeText(data.referralUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="sb-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg">มิเตอร์รักษายอดรายปี (2,000 บาท)</h2>
          {data.quota.isMet ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-sb-ok/20 text-sb-ok">
              <ShieldCheck className="w-3.5 h-3.5" /> ผ่านเกณฑ์แล้ว
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5" /> เหลือ {data.quota.daysLeft} วัน
            </span>
          )}
        </div>
        <div className="w-full h-3 rounded-full bg-sb-panel2 overflow-hidden">
          <div
            className={`h-full transition-all ${data.quota.isMet ? "bg-sb-ok" : "bg-sb-pink"}`}
            style={{ width: `${Math.min(100, data.quota.progressPct)}%` }}
          />
        </div>
        <div className="flex justify-between text-xs text-sb-mute">
          <span>
            ยอดจัดส่งสำเร็จ:{" "}
            <b className="text-sb-ink">{formatBaht(data.quota.deliveredVolumeBaht)}</b>
          </span>
          <span>
            เป้าหมาย: <b className="text-sb-ink">{formatBaht(data.quota.quotaBaht)}</b>
          </span>
        </div>
        {!data.quota.isMet && (
          <p className="text-xs text-amber-300">
            ต้องสะสมเพิ่มอีก {formatBaht(data.quota.remainingBaht)} ภายใน{" "}
            {new Date(data.agent.cycleEndsAt).toLocaleDateString("th-TH")} (นับรวมยอดซื้อเอง +
            ลูกค้าในสังกัด)
          </p>
        )}
      </div>

      <div className="sb-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg flex items-center gap-1.5">
            <QrCode className="w-4 h-4 text-sb-pink2" />
            ลิงก์ & QR แนะนำลูกค้า (รับ 3%)
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sb-pink/20 text-sb-pink2">
            {data.agent.agentCode}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <div className="shrink-0 bg-white p-2 rounded-xl border border-sb-line">
            <img
              src="/api/sa/qr"
              alt={`QR แนะนำลูกค้า ${data.agent.agentCode}`}
              className="w-28 h-28 object-contain"
            />
          </div>
          <div className="flex-1 space-y-2.5 w-full min-w-0">
            <p className="text-xs text-sb-mute">
              แชร์ลิงก์หรือ QR นี้ให้ลูกค้า เมื่อเปิดสั่งซื้อ ระบบจะผูกสังกัดให้คุณถาวรและส่งออเดอร์เข้า{" "}
              <b className="text-sb-ink">{data.agent.dc.name}</b>
            </p>
            <input
              type="text"
              readOnly
              value={data.referralUrl}
              className="sb-input text-xs w-full"
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={copyReferral} className="sb-btn-pink text-xs">
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
              </button>
              <a
                href="/api/sa/qr?download=1"
                download={`${data.agent.agentCode}-qr.png`}
                className="sb-btn-dark text-xs"
              >
                <Download className="w-3.5 h-3.5" /> บันทึกรูป QR
              </a>
            </div>
          </div>
        </div>

        <div className="text-[11px] text-sb-mute flex items-center gap-1.5">
          <Share2 className="w-3.5 h-3.5 text-[#06C755]" />
          <span>ลูกค้ากดสั่งเองได้ 3% · คุณคีย์ออเดอร์แทนลูกค้าได้ 6% (หลังจัดส่งสำเร็จ)</span>
        </div>
      </div>
    </div>
  );
}
