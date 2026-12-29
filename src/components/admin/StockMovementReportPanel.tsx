"use client";

import { useCallback, useEffect, useState } from "react";
import type { StockReportRange } from "@/domain/stock-movement-report";
import type { StockMovementReportDto } from "@/services/stock-movement-report.service";
import { StockMovementReportFilters } from "./StockMovementReportFilters";
import { StockMovementReportSummaryCards } from "./StockMovementReportSummaryCards";
import { StockMovementReportTable } from "./StockMovementReportTable";
import { fetchStockMovementReport } from "./stock-report-api";

export function StockMovementReportPanel({ dcId }: { dcId?: string }) {
  const [range, setRange] = useState<StockReportRange>("30d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [onlyMoved, setOnlyMoved] = useState(false);

  const [report, setReport] = useState<StockMovementReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    if (range === "custom" && from && to && from > to) {
      return;
    }
    setLoading(true);
    setError(null);
    const res = await fetchStockMovementReport({
      range,
      from: range === "custom" ? from : undefined,
      to: range === "custom" ? to : undefined,
      dcId,
      categoryId: categoryId || undefined,
      search: debouncedSearch || undefined,
      onlyMoved,
    });
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setReport(res.report);
  }, [range, from, to, dcId, categoryId, debouncedSearch, onlyMoved]);

  useEffect(() => {
    void load();
  }, [load]);

  function handleSelectQuickRange(next: Exclude<StockReportRange, "custom">) {
    setRange(next);
    setFrom("");
    setTo("");
  }

  function handleChangeFrom(value: string) {
    setFrom(value);
    if (value || to) setRange("custom");
    else setRange("30d");
  }

  function handleChangeTo(value: string) {
    setTo(value);
    if (from || value) setRange("custom");
    else setRange("30d");
  }

  return (
    <div className="space-y-6">
      <StockMovementReportFilters
        range={range}
        from={from}
        to={to}
        categoryId={categoryId}
        search={search}
        onlyMoved={onlyMoved}
        categories={report?.categories ?? []}
        onSelectQuickRange={handleSelectQuickRange}
        onChangeFrom={handleChangeFrom}
        onChangeTo={handleChangeTo}
        onChangeCategory={setCategoryId}
        onChangeSearch={setSearch}
        onToggleOnlyMoved={setOnlyMoved}
      />

      {error && (
        <div className="rounded-xl bg-red-950/50 border border-sb-orange/50 px-4 py-2.5 text-sm text-sb-orange">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="sb-panel text-center text-sb-mute py-10">
          กำลังคำนวณรายงานความเคลื่อนไหวสต็อก...
        </div>
      ) : report ? (
        <>
          <StockMovementReportSummaryCards totals={report.totals} />
          <div className={loading ? "opacity-60 transition-opacity" : ""}>
            <StockMovementReportTable rows={report.rows} totals={report.totals} />
          </div>
        </>
      ) : null}
    </div>
  );
}
