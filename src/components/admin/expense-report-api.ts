import type { ExpenseReportDto, OperatingExpenseDto } from "@/services/expense.service";
import type { ReportRange } from "@/services/report.service";

export async function fetchExpenseReport(
  range: ReportRange
): Promise<{ ok: true; report: ExpenseReportDto } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/admin/reports/expenses?range=${range}`);
    const data = (await res.json()) as { report?: ExpenseReportDto; error?: string };
    if (!res.ok || !data.report) {
      return { ok: false, error: data.error || "โหลดรายงานค่าใช้จ่ายไม่สำเร็จ" };
    }
    return { ok: true, report: data.report };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ" };
  }
}

export async function requestCreateOperatingExpense(
  payload: Record<string, unknown>
): Promise<{ ok: true; expense: OperatingExpenseDto } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/admin/reports/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { expense?: OperatingExpenseDto; error?: string };
    if (!res.ok || !data.expense) {
      return { ok: false, error: data.error || "บันทึกค่าใช้จ่ายไม่สำเร็จ" };
    }
    return { ok: true, expense: data.expense };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ" };
  }
}

export async function requestDeleteOperatingExpense(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/admin/reports/expenses/${id}`, { method: "DELETE" });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || "ลบรายการค่าใช้จ่ายไม่สำเร็จ" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ" };
  }
}
