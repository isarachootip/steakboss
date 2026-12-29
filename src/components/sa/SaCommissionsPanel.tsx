"use client";

import { formatBaht } from "@/lib/format";
import { COMMISSION_STATUS_LABELS, type CommissionEntryStatus } from "@/domain/sales-agent";
import type { SaDashboardDto } from "./sa-portal-types";

export function SaCommissionsPanel({ data }: { data: SaDashboardDto }) {
  return (
    <div className="space-y-4">
      <div className="sb-panel space-y-3">
        <h2 className="font-display font-bold text-lg">รายการค่าคอมมิชชันล่าสุด</h2>
        <div className="divide-y divide-sb-line text-xs">
          {data.recentEntries.map((e) => (
            <div key={e.id} className="py-2.5 flex justify-between items-center gap-2">
              <div>
                <p className="font-semibold text-sm">{e.orderNo} · {e.customerName}</p>
                <p className="text-sb-mute">
                  {e.sourceType === "SA_PLACED" ? "SA ส่งออเดอร์ (6%)" : "ลูกค้าสั่งเอง (3%)"} · ฐาน {formatBaht(e.baseAmountBaht)}
                </p>
              </div>
              <div className="text-right">
                <p className="font-bold text-sb-pink2">{formatBaht(e.commissionBaht)}</p>
                <p className="text-sb-mute">
                  {COMMISSION_STATUS_LABELS[e.status as CommissionEntryStatus] ?? e.status}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="sb-panel space-y-3">
        <h2 className="font-display font-bold text-lg">ประวัติรอบโอนเงิน (Payouts)</h2>
        {data.payouts.length === 0 ? (
          <p className="text-xs text-sb-mute">ยังไม่มีประวัติรอบโอนเงิน</p>
        ) : (
          <div className="divide-y divide-sb-line text-xs">
            {data.payouts.map((p) => (
              <div key={p.id} className="py-2.5 flex justify-between items-center gap-2">
                <div>
                  <p className="font-semibold text-sm">{p.payoutNo} · {p.periodLabel}</p>
                  <p className="text-sb-mute">{p.entryCount} รายการ · สถานะ {p.status}</p>
                </div>
                <div className="text-right space-y-1">
                  <p className="font-bold text-sb-ok">{formatBaht(p.totalAmountBaht)}</p>
                  {p.slipUrl && (
                    <a href={p.slipUrl} target="_blank" rel="noreferrer" className="text-sb-pink2 underline block">
                      ดูสลิปโอน
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
