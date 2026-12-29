import type { StockReportRange } from "@/domain/stock-movement-report";
import type { StockMovementReportDto } from "@/services/stock-movement-report.service";

export interface StockReportFilterParams {
  range: StockReportRange;
  from?: string;
  to?: string;
  dcId?: string;
  categoryId?: string;
  search?: string;
  onlyMoved?: boolean;
}

export async function fetchStockMovementReport(
  params: StockReportFilterParams
): Promise<{ ok: true; report: StockMovementReportDto } | { ok: false; error: string }> {
  try {
    const qs = new URLSearchParams({ range: params.range });
    if (params.range === "custom") {
      if (params.from) qs.set("from", params.from);
      if (params.to) qs.set("to", params.to);
    }
    if (params.dcId) qs.set("dcId", params.dcId);
    if (params.categoryId) qs.set("categoryId", params.categoryId);
    if (params.search?.trim()) qs.set("search", params.search.trim());
    if (params.onlyMoved) qs.set("onlyMoved", "true");

    const res = await fetch(`/api/admin/reports/stock-movements?${qs.toString()}`);
    const data = (await res.json()) as { report?: StockMovementReportDto; error?: string };
    if (!res.ok || !data.report) {
      return { ok: false, error: data.error || "โหลดรายงานความเคลื่อนไหวสต็อกไม่สำเร็จ" };
    }
    return { ok: true, report: data.report };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ" };
  }
}
