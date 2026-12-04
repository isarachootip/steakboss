"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { AiUsageCategory, AiUsageChannel, AiUsageDatePreset } from "@/domain/ai-token-pricing";
import { AiUsageDailyChart } from "./AiUsageDailyChart";
import { AiUsageSessionTable } from "./AiUsageSessionTable";
import { AiUsageSummaryCards } from "./AiUsageSummaryCards";
import { CATEGORY_LABELS, type AiUsageReportPayload } from "./ai-usage-types";

function getTodayBangkokYmd(): string {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

const PRESETS: ReadonlyArray<{ value: AiUsageDatePreset; label: string }> = [
  { value: "today", label: "วันนี้" },
  { value: "7d", label: "7 วัน" },
  { value: "30d", label: "30 วัน" },
  { value: "custom", label: "กำหนดเอง" },
];

export function AiUsageReportPanel() {
  const [preset, setPreset] = useState<AiUsageDatePreset>("7d");
  const [fromDate, setFromDate] = useState<string>(() => getTodayBangkokYmd());
  const [toDate, setToDate] = useState<string>(() => getTodayBangkokYmd());
  const [category, setCategory] = useState<AiUsageCategory | "">("");
  const [channel, setChannel] = useState<AiUsageChannel | "">("");
  const [page, setPage] = useState(1);
  const [report, setReport] = useState<AiUsageReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ preset, page: String(page), limit: "20" });
    if (preset === "custom" && fromDate && toDate) {
      params.set("from", fromDate);
      params.set("to", toDate);
    }
    if (category) params.set("category", category);
    if (channel) params.set("channel", channel);

    try {
      const res = await fetch(`/api/admin/reports/ai-usage?${params.toString()}`);
      const json = (await res.json()) as { report?: AiUsageReportPayload; error?: string };
      if (!res.ok || !json.report) {
        setError(json.error || "ไม่สามารถโหลดรายงาน AI Token ได้");
        setReport(null);
      } else {
        setReport(json.report);
      }
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [preset, fromDate, toDate, category, channel, page]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  return (
    <div className="space-y-6">
      <div className="sb-panel space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => {
                  setPreset(p.value);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border ${
                  preset === p.value ? "bg-sb-ink text-sb-bg border-sb-ink" : "border-sb-line"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadReport()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sb-line text-xs font-semibold hover:bg-sb-panel2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> รีเฟรช
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-3 text-xs">
          {preset === "custom" && (
            <>
              <label className="space-y-1">
                <span className="block text-sb-mute">ตั้งแต่วันที่</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                  className="sb-input py-1.5 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-sb-mute">ถึงวันที่</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(1);
                  }}
                  className="sb-input py-1.5 text-xs"
                />
              </label>
            </>
          )}

          <label className="space-y-1">
            <span className="block text-sb-mute">หมวดหมู่ AI</span>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as AiUsageCategory | "");
                setPage(1);
              }}
              className="sb-input py-1.5 text-xs"
            >
              <option value="">ทุกหมวดหมู่</option>
              {(["LIVE_VOICE", "CHAT", "SLIP_VERIFY", "RECEIPT_OCR"] as const).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-sb-mute">ช่องทาง</span>
            <select
              value={channel}
              onChange={(e) => {
                setChannel(e.target.value as AiUsageChannel | "");
                setPage(1);
              }}
              className="sb-input py-1.5 text-xs"
            >
              <option value="">ทุกช่องทาง</option>
              <option value="WEB">Web</option>
              <option value="LINE">LINE</option>
              <option value="ADMIN">Admin</option>
            </select>
          </label>

          {report && (
            <span className="text-sb-mute ml-auto">
              ช่วงข้อมูล: {report.range.fromDate} ถึง {report.range.toDate} (UTC+7)
            </span>
          )}
        </div>
      </div>

      {error ? (
        <div className="sb-panel text-center text-red-400 py-8 text-sm">{error}</div>
      ) : loading && !report ? (
        <div className="sb-panel text-center text-sb-mute py-10">กำลังคำนวณรายงาน AI Token...</div>
      ) : report ? (
        <>
          <AiUsageSummaryCards summary={report.summary} byCategory={report.byCategory} />
          <AiUsageDailyChart dailyUsage={report.dailyUsage} />
          <AiUsageSessionTable
            sessions={report.sessions}
            pagination={report.pagination}
            onPageChange={setPage}
          />
        </>
      ) : null}
    </div>
  );
}
