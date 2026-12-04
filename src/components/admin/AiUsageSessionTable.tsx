"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { AiUsageSessionEventsRow } from "./AiUsageSessionEventsRow";
import {
  CATEGORY_LABELS,
  formatBangkokDateTime,
  formatBangkokTimeOnly,
  formatCostThb,
  formatCostUsd,
  formatDurationSec,
  formatTokens,
  type AiUsageEventItem,
  type AiUsageSessionItem,
} from "./ai-usage-types";

interface Props {
  sessions: AiUsageSessionItem[];
  pagination: { page: number; limit: number; totalCount: number; totalPages: number };
  onPageChange: (page: number) => void;
}

export function AiUsageSessionTable({ sessions, pagination, onPageChange }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [eventsMap, setEventsMap] = useState<Record<string, AiUsageEventItem[]>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});

  async function toggleRow(sessionId: string) {
    if (expandedId === sessionId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(sessionId);
    if (eventsMap[sessionId]) return;

    setLoadingId(sessionId);
    try {
      const res = await fetch(`/api/admin/reports/ai-usage/${encodeURIComponent(sessionId)}`);
      const json = (await res.json()) as { events?: AiUsageEventItem[]; error?: string };
      if (!res.ok || !json.events) {
        setErrorMap((prev) => ({ ...prev, [sessionId]: json.error || "โหลดรายละเอียดรายเทิร์นไม่สำเร็จ" }));
      } else {
        setEventsMap((prev) => ({ ...prev, [sessionId]: json.events! }));
      }
    } catch {
      setErrorMap((prev) => ({ ...prev, [sessionId]: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ" }));
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className="sb-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-bold text-lg">ประวัติการใช้ Token รายการสนทนา</h2>
        <span className="text-xs text-sb-mute">
          คลิกที่แถวเพื่อขยายดูรายละเอียดรายเทิร์น · ทั้งหมด {pagination.totalCount.toLocaleString("th-TH")} รายการ
        </span>
      </div>

      {sessions.length === 0 ? (
        <p className="text-sm text-sb-mute py-8 text-center">ยังไม่มีรายการสนทนาในช่วงเวลาและตัวกรองนี้</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-sb-line text-left text-xs text-sb-mute">
                <th className="py-2 w-6" />
                <th className="py-2 pr-3">วัน-เวลาเริ่ม (เวลาไทย)</th>
                <th className="py-2 px-2">หมวดหมู่ / ช่องทาง</th>
                <th className="py-2 px-2">ลูกค้า / อ้างอิง</th>
                <th className="py-2 px-2">โมเดล</th>
                <th className="py-2 px-2 text-right">รอบ / เวลา</th>
                <th className="py-2 px-2 text-right">รวม Token</th>
                <th className="py-2 pl-2 text-right">ค่าใช้จ่าย</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sb-line">
              {sessions.map((s) => {
                const isOpen = expandedId === s.id;
                const turnEvents = eventsMap[s.id];
                return (
                  <Fragment key={s.id}>
                    <tr
                      onClick={() => void toggleRow(s.id)}
                      className="cursor-pointer hover:bg-sb-panel2/60 transition-colors"
                    >
                      <td className="py-2.5 text-sb-mute">
                        {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs whitespace-nowrap">
                        <div>{formatBangkokDateTime(s.startedAt)}</div>
                        {s.endedAt && (
                          <div className="text-[11px] text-sb-mute">
                            ถึง {formatBangkokTimeOnly(s.endedAt)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-semibold text-xs">
                          {CATEGORY_LABELS[s.category] ?? s.category}
                        </div>
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[11px] bg-sb-panel2 text-sb-mute">
                          {s.channel}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-xs">
                        <div className="font-medium">{s.customerName}</div>
                        {s.referenceLabel && <div className="text-sb-mute">{s.referenceLabel}</div>}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px] text-sb-mute">{s.model}</td>
                      <td className="py-2.5 px-2 text-right text-xs whitespace-nowrap">
                        <div>{s.turnCount} รอบ</div>
                        <div className="text-sb-mute">{formatDurationSec(s.durationSec)}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right whitespace-nowrap">
                        <div className="font-bold">{formatTokens(s.totalTokens)}</div>
                        <div className="text-[11px] text-sb-mute">
                          In {formatTokens(s.promptTokens)} / Out {formatTokens(s.outputTokens)}
                        </div>
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        <div className="font-semibold text-emerald-300">{formatCostThb(s.costThb)}</div>
                        <div className="text-[11px] text-sb-mute">{formatCostUsd(s.costUsd)}</div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-sb-panel2/40">
                        <td colSpan={8} className="p-3">
                          <AiUsageSessionEventsRow
                            loading={loadingId === s.id}
                            error={errorMap[s.id]}
                            events={turnEvents}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 border-t border-sb-line text-xs">
          <span className="text-sb-mute">
            หน้า {pagination.page} / {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="px-3 py-1.5 rounded-lg border border-sb-line disabled:opacity-40"
            >
              ก่อนหน้า
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="px-3 py-1.5 rounded-lg border border-sb-line disabled:opacity-40"
            >
              ถัดไป
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
