"use client";

import {
  CATEGORY_LABELS,
  formatCostThb,
  formatCostUsd,
  formatTokens,
  type AiUsageCategoryItem,
  type AiUsageReportPayload,
} from "./ai-usage-types";

interface Props {
  summary: AiUsageReportPayload["summary"];
  byCategory: AiUsageCategoryItem[];
}

export function AiUsageSummaryCards({ summary, byCategory }: Props) {
  const maxCatTokens = Math.max(1, ...byCategory.map((c) => c.totalTokens));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sb-panel">
          <p className="text-xs text-sb-mute">Token รวมทั้งหมด</p>
          <p className="font-display font-extrabold text-2xl mt-1">
            {formatTokens(summary.totalTokens)}
          </p>
          <p className="text-xs text-sb-mute mt-1">
            In {formatTokens(summary.promptTokens)} · Out {formatTokens(summary.outputTokens)}
          </p>
        </div>

        <div className="sb-panel">
          <p className="text-xs text-sb-mute">Cached & Thinking Token</p>
          <p className="font-display font-extrabold text-2xl mt-1">
            {formatTokens(summary.cachedTokens)}
          </p>
          <p className="text-xs text-sb-mute mt-1">
            Thinking: {formatTokens(summary.thinkingTokens)}
          </p>
        </div>

        <div className="sb-panel">
          <p className="text-xs text-sb-mute">จำนวนครั้งการสนทนา / งาน AI</p>
          <p className="font-display font-extrabold text-2xl mt-1">
            {summary.totalSessions.toLocaleString("th-TH")} ครั้ง
          </p>
          <p className="text-xs text-sb-mute mt-1">
            รวม {summary.totalTurns.toLocaleString("th-TH")} เทิร์น/คำขอ
          </p>
        </div>

        <div className="sb-panel border-emerald-700/40 bg-emerald-950/25">
          <p className="text-xs text-emerald-300">ประมาณการค่าใช้จ่าย AI</p>
          <p className="font-display font-extrabold text-2xl text-emerald-200 mt-1">
            {formatCostThb(summary.costThb)}
          </p>
          <p className="text-xs text-emerald-300/80 mt-1">{formatCostUsd(summary.costUsd)}</p>
        </div>
      </div>

      <div className="sb-panel space-y-3">
        <h2 className="font-display font-bold text-base">สัดส่วนการใช้ Token แยกตามหมวดหมู่</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {byCategory.map((cat) => (
            <div key={cat.category} className="space-y-1 text-sm">
              <div className="flex justify-between gap-2">
                <span className="font-medium">
                  {CATEGORY_LABELS[cat.category] ?? cat.category}{" "}
                  <span className="text-xs text-sb-mute">({cat.sessions} ครั้ง)</span>
                </span>
                <span className="font-bold">
                  {formatTokens(cat.totalTokens)}{" "}
                  <span className="text-xs text-emerald-300 font-normal">
                    ({formatCostThb(cat.costThb)})
                  </span>
                </span>
              </div>
              <div className="h-2 rounded-full bg-sb-panel2 overflow-hidden">
                <div
                  className="h-full bg-sb-pink rounded-full"
                  style={{
                    width: `${cat.totalTokens > 0 ? Math.max(3, Math.round((cat.totalTokens / maxCatTokens) * 100)) : 0}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
