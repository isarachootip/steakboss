import type { CashflowReportDto } from "@/services/cashflow.service";
import type { OperatingIncomeDto } from "@/services/income.service";
import type { ReportRange } from "@/services/report.service";

export async function fetchCashflowReport(
  range: ReportRange,
  dcId?: string
): Promise<{ ok: true; report: CashflowReportDto } | { ok: false; error: string }> {
  try {
    const qs = new URLSearchParams({ range });
    if (dcId) qs.set("dcId", dcId);
    const res = await fetch(`/api/admin/reports/cashflow?${qs.toString()}`);
    const data = (await res.json()) as { report?: CashflowReportDto; error?: string };
    if (!res.ok || !data.report) {
      return { ok: false, error: data.error || "โหลดบัญชีรายรับ–รายจ่ายไม่สำเร็จ" };
    }
    return { ok: true, report: data.report };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ" };
  }
}

export async function requestCreateOperatingIncome(
  payload: Record<string, unknown>
): Promise<{ ok: true; income: OperatingIncomeDto } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/admin/reports/incomes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { income?: OperatingIncomeDto; error?: string };
    if (!res.ok || !data.income) {
      return { ok: false, error: data.error || "บันทึกรายรับไม่สำเร็จ" };
    }
    return { ok: true, income: data.income };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ" };
  }
}

export async function requestDeleteOperatingIncome(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/admin/reports/incomes/${id}`, { method: "DELETE" });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || "ลบรายการรายรับไม่สำเร็จ" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ" };
  }
}
