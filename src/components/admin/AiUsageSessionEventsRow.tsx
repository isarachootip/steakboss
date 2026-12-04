"use client";

import {
  FEATURE_LABELS,
  formatBangkokTimeOnly,
  formatCostThb,
  formatTokens,
  type AiUsageEventItem,
} from "./ai-usage-types";

interface Props {
  loading: boolean;
  error?: string;
  events?: AiUsageEventItem[];
}

export function AiUsageSessionEventsRow({ loading, error, events }: Props) {
  if (loading) {
    return <p className="text-xs text-sb-mute">กำลังโหลดรายละเอียดรายเทิร์น...</p>;
  }
  if (error) {
    return <p className="text-xs text-red-400">{error}</p>;
  }
  if (!events || events.length === 0) {
    return <p className="text-xs text-sb-mute">ยังไม่มีข้อมูลเทิร์นย่อยใน Session นี้</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-sb-mute border-b border-sb-line">
            <th className="py-1.5 text-left">เวลา</th>
            <th className="py-1.5 text-left">ประเภทงาน</th>
            <th className="py-1.5 text-right">Prompt</th>
            <th className="py-1.5 text-right">Output</th>
            <th className="py-1.5 text-right">Cached</th>
            <th className="py-1.5 text-right">Thinking</th>
            <th className="py-1.5 text-right">รวม</th>
            <th className="py-1.5 text-right">ค่าใช้จ่าย</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-sb-line/60">
          {events.map((ev) => (
            <tr key={ev.id}>
              <td className="py-1.5 font-mono">{formatBangkokTimeOnly(ev.createdAt)}</td>
              <td className="py-1.5">{FEATURE_LABELS[ev.feature] ?? ev.feature}</td>
              <td className="py-1.5 text-right">{formatTokens(ev.promptTokens)}</td>
              <td className="py-1.5 text-right">{formatTokens(ev.outputTokens)}</td>
              <td className="py-1.5 text-right text-sb-mute">{formatTokens(ev.cachedTokens)}</td>
              <td className="py-1.5 text-right text-sb-mute">{formatTokens(ev.thinkingTokens)}</td>
              <td className="py-1.5 text-right font-bold">{formatTokens(ev.totalTokens)}</td>
              <td className="py-1.5 text-right text-emerald-300">{formatCostThb(ev.costThb)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
