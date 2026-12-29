"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { AiUsageReportPanel } from "./AiUsageReportPanel";
import { CashflowReportPanel } from "./CashflowReportPanel";
import { DcFilterSelect } from "./DcFilterSelect";
import {
  SalesOverviewReportPanel,
  type SalesReportPayload,
} from "./SalesOverviewReportPanel";
import { StockMovementReportPanel } from "./StockMovementReportPanel";

type ReportTab = "sales" | "expenses" | "stock-movements" | "ai-tokens";

const TAB_META: Record<ReportTab, { title: string; subtitle: string }> = {
  sales: {
    title: "รายงานยอดขาย กำไร & กระทบยอด",
    subtitle: "วิเคราะห์ยอดขายตามช่องทาง ต้นทุน COGS และการกระทบยอด PromptPay / COD",
  },
  expenses: {
    title: "บัญชีรายรับ–รายจ่าย & ค่าขนส่ง/กล่อง",
    subtitle: "รวมรายรับจากออเดอร์/Quick PO/รายรับอื่นๆ และรายจ่ายค่าขนส่ง ค่ากล่อง หรือบันทึกเอง",
  },
  "stock-movements": {
    title: "รายงานความเคลื่อนไหวสต็อก (Stock Movement)",
    subtitle: "สรุปยอดยกมา รับเข้า PO / Adjust-IN จ่ายออก Order / Adjust-OUT และคงเหลือปลายงวดรายสินค้า",
  },
  "ai-tokens": {
    title: "รายงานการใช้ AI Token",
    subtitle: "ติดตามปริมาณ Token และค่าใช้จ่ายประมาณการรายครั้งและรายวัน (เฉพาะเจ้าของร้าน)",
  },
};

export function ReportsDashboard() {
  const [activeTab, setActiveTab] = useState<ReportTab>("sales");
  const [canViewAiUsage, setCanViewAiUsage] = useState(false);
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "all">("30d");
  const [dcId, setDcId] = useState("");
  const [report, setReport] = useState<SalesReportPayload | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams({ range });
    if (dcId) qs.set("dcId", dcId);
    fetch(`/api/admin/reports/overview?${qs.toString()}`)
      .then((r) => r.json())
      .then((d: { report?: SalesReportPayload; includeCost?: boolean }) => {
        if (d.report) setReport(d.report);
        if (typeof d.includeCost === "boolean") setCanViewAiUsage(d.includeCost);
      })
      .catch(() => {});
  }, [range, dcId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-3xl">{TAB_META[activeTab].title}</h1>
          <p className="text-sm text-sb-mute">{TAB_META[activeTab].subtitle}</p>
        </div>
        {activeTab === "sales" && (
          <div className="flex flex-wrap gap-2">
            {(["7d", "30d", "90d", "all"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold border ${
                  range === r ? "bg-sb-ink text-sb-bg border-sb-ink" : "border-sb-line"
                }`}
              >
                {r === "all" ? "ทั้งหมด" : `${r}`}
              </button>
            ))}
            <a
              href={`/api/admin/reports/export${dcId ? `?dcId=${encodeURIComponent(dcId)}` : ""}`}
              className="sb-btn min-h-[38px] px-4 text-xs"
            >
              <Download className="w-4 h-4" /> Export CSV (Excel)
            </a>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sb-line pb-2">
        <div className="flex flex-wrap gap-2">
          {([
            { key: "sales", label: "ยอดขาย & กำไร", show: true },
            { key: "expenses", label: "บัญชีรายรับ–รายจ่าย", show: true },
            { key: "stock-movements", label: "ความเคลื่อนไหวสต็อก", show: true },
            { key: "ai-tokens", label: "รายงาน AI Token", show: canViewAiUsage },
          ] as const)
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`px-4 py-2 rounded-lg text-sm font-bold ${
                  activeTab === t.key ? "bg-sb-ink text-sb-bg" : "text-sb-mute hover:bg-sb-panel2"
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>
        {activeTab !== "ai-tokens" && (
          <DcFilterSelect
            enabled={canViewAiUsage}
            value={dcId}
            onChange={setDcId}
            className="sb-input text-xs py-1.5 max-w-[220px]"
          />
        )}
      </div>

      {activeTab === "expenses" ? (
        <CashflowReportPanel dcId={dcId || undefined} />
      ) : activeTab === "stock-movements" ? (
        <StockMovementReportPanel dcId={dcId || undefined} />
      ) : activeTab === "ai-tokens" && canViewAiUsage ? (
        <AiUsageReportPanel />
      ) : (
        <SalesOverviewReportPanel report={report} />
      )}
    </div>
  );
}
