"use client";

import {
  formatCostThb,
  formatTokens,
  type AiUsageDailyItem,
} from "./ai-usage-types";

interface Props {
  dailyUsage: AiUsageDailyItem[];
}

export function AiUsageDailyChart({ dailyUsage }: Props) {
  const maxTokens = Math.max(1, ...dailyUsage.map((d) => d.totalTokens));

  return (
    <div className="sb-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-bold text-lg">สรุปการใช้ Token รายวัน (เวลาไทย UTC+7)</h2>
        <span className="text-xs text-sb-mute">{dailyUsage.length} วันที่มีการใช้งาน</span>
      </div>

      {dailyUsage.length === 0 ? (
        <p className="text-sm text-sb-mute py-6 text-center">
          ยังไม่มีข้อมูลการใช้ AI Token ในช่วงวันที่เลือก
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-sb-line text-left text-xs text-sb-mute">
                <th className="py-2 pr-3">วันที่</th>
                <th className="py-2 px-2 text-right">ครั้ง</th>
                <th className="py-2 px-2 text-right">เทิร์น</th>
                <th className="py-2 px-2 text-right">Input</th>
                <th className="py-2 px-2 text-right">Output</th>
                <th className="py-2 px-2 text-right">รวม Token</th>
                <th className="py-2 px-3 w-36 hidden sm:table-cell">สัดส่วน</th>
                <th className="py-2 pl-2 text-right">ค่าใช้จ่าย</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sb-line">
              {dailyUsage.map((d) => (
                <tr key={d.date} className="hover:bg-sb-panel2/50">
                  <td className="py-2.5 pr-3 font-mono text-xs">{d.date}</td>
                  <td className="py-2.5 px-2 text-right">{d.sessions.toLocaleString("th-TH")}</td>
                  <td className="py-2.5 px-2 text-right text-sb-mute">
                    {d.turns.toLocaleString("th-TH")}
                  </td>
                  <td className="py-2.5 px-2 text-right text-xs">
                    {formatTokens(d.promptTokens)}
                  </td>
                  <td className="py-2.5 px-2 text-right text-xs">
                    {formatTokens(d.outputTokens)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-bold">
                    {formatTokens(d.totalTokens)}
                  </td>
                  <td className="py-2.5 px-3 hidden sm:table-cell">
                    <div className="h-2 rounded-full bg-sb-panel2 overflow-hidden">
                      <div
                        className="h-full bg-sb-orange rounded-full"
                        style={{
                          width: `${Math.max(4, Math.round((d.totalTokens / maxTokens) * 100))}%`,
                        }}
                      />
                    </div>
                  </td>
                  <td className="py-2.5 pl-2 text-right font-semibold text-emerald-300">
                    {formatCostThb(d.costThb)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
