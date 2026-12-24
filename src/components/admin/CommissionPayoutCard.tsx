"use client";

import { CheckCircle2 } from "lucide-react";
import { formatBaht } from "@/lib/format";
import { ImageUploadField } from "./ImageUploadField";

export interface PayoutRow {
  id: string;
  payoutNo: string;
  periodLabel: string;
  entryCount: number;
  totalAmountBaht: number;
  status: string;
  slipUrl: string | null;
  transferRef: string;
  paidAt: string | null;
  dc: { id: string; code: string; name: string };
  agent: {
    agentCode: string;
    promptpayId: string;
    bankName: string;
    bankAccountNo: string;
    user: { name: string; phone: string | null };
  };
}

export function CommissionPayoutCard({
  payout,
  draft,
  onDraftChange,
  onConfirmPaid,
}: {
  payout: PayoutRow;
  draft: { slipUrl: string; transferRef: string };
  onDraftChange: (next: { slipUrl: string; transferRef: string }) => void;
  onConfirmPaid: () => void;
}) {
  return (
    <div className="sb-panel space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <p className="font-bold text-sm">
            {payout.payoutNo} · {payout.periodLabel}
          </p>
          <p className="text-xs text-sb-mute">
            {payout.agent.agentCode} {payout.agent.user.name} · {payout.dc.name} · พร้อมเพย์/บัญชี:{" "}
            {payout.agent.promptpayId || payout.agent.bankAccountNo || "-"}
            {payout.agent.bankName ? ` (${payout.agent.bankName})` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display font-bold text-xl text-sb-pink2">
            {formatBaht(payout.totalAmountBaht)}
          </p>
          <p className="text-xs text-sb-mute">
            {payout.entryCount} ออเดอร์ · สถานะ: {payout.status}
          </p>
        </div>
      </div>

      {payout.status === "DRAFT" ? (
        <div className="space-y-2.5 pt-2 border-t border-sb-line/60">
          <ImageUploadField
            label="อัปโหลดรูปสลิปการโอนค่าคอมมิชชัน *"
            value={draft.slipUrl}
            onChange={(url) => onDraftChange({ ...draft, slipUrl: url })}
            placeholder="อัปโหลดไฟล์สลิป หรือวางลิงก์รูปสลิป"
            compact
          />
          <div className="flex flex-wrap gap-2 items-center">
            <input
              placeholder="เลขอ้างอิงการโอน (Transfer Ref)"
              value={draft.transferRef}
              onChange={(e) => onDraftChange({ ...draft, transferRef: e.target.value })}
              className="sb-input text-xs flex-1 min-w-[200px]"
            />
            <button
              type="button"
              disabled={!draft.slipUrl.trim()}
              onClick={onConfirmPaid}
              className="sb-btn-pink text-xs disabled:opacity-40"
            >
              <CheckCircle2 className="w-4 h-4" /> ยืนยันโอนแล้ว & ลงบัญชี Expense
            </button>
          </div>
        </div>
      ) : (
        <div className="text-xs text-sb-ok flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sb-line/60">
          <span>
            โอนแล้วเมื่อ {payout.paidAt ? new Date(payout.paidAt).toLocaleString("th-TH") : "-"}
            {payout.transferRef ? ` · Ref: ${payout.transferRef}` : ""}
          </span>
          {payout.slipUrl && (
            <a
              href={payout.slipUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 underline text-sb-pink2"
            >
              <img
                src={payout.slipUrl}
                alt={`สลิป ${payout.payoutNo}`}
                className="w-8 h-8 rounded object-cover border border-sb-line"
              />
              ดูสลิปการโอน
            </a>
          )}
        </div>
      )}
    </div>
  );
}
