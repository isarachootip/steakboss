"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";
import { formatBaht } from "@/lib/format";
import type {
  OperatingExpenseDto,
  PoShippingExpenseRowDto,
} from "@/services/expense.service";
import { formatDateTH } from "./po-ui-helpers";

export function ExpenseReportTables({
  operatingExpenses,
  poShippingRows,
  deletingId,
  onDeleteExpense,
}: {
  operatingExpenses: ReadonlyArray<OperatingExpenseDto>;
  poShippingRows: ReadonlyArray<PoShippingExpenseRowDto>;
  deletingId: string | null;
  onDeleteExpense: (expense: OperatingExpenseDto) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="sb-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg">
            รายการค่าใช้จ่ายนอก PO ({operatingExpenses.length})
          </h2>
          <span className="text-xs text-sb-mute">ค่ากล่อง ลังโฟม ขนส่ง และค่าใช้จ่ายดำเนินงาน</span>
        </div>
        {operatingExpenses.length === 0 ? (
          <p className="text-sm text-sb-mute py-6 text-center">
            ยังไม่มีรายการค่าใช้จ่ายนอก PO ในช่วงเวลานี้
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-sb-line text-xs text-sb-mute">
                  <th className="text-left py-2">วันที่</th>
                  <th className="text-left py-2">หมวดหมู่</th>
                  <th className="text-left py-2">รายการ / ร้านค้า</th>
                  <th className="text-left py-2">เลขที่บิล</th>
                  <th className="text-right py-2">จำนวนเงิน</th>
                  <th className="text-right py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sb-line">
                {operatingExpenses.map((exp) => (
                  <tr key={exp.id}>
                    <td className="py-2.5 pr-2 whitespace-nowrap text-xs text-sb-mute">
                      {formatDateTH(exp.expenseDate)}
                    </td>
                    <td className="py-2.5 pr-2 whitespace-nowrap text-xs">
                      <span className="px-2 py-0.5 rounded-full bg-sb-panel2 border border-sb-line">
                        {exp.categoryLabel}
                      </span>
                    </td>
                    <td className="py-2.5 pr-2">
                      <p className="font-medium text-sb-ink">{exp.title}</p>
                      {(exp.vendorName || exp.note) && (
                        <p className="text-xs text-sb-mute">
                          {[exp.vendorName, exp.note].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 pr-2 text-xs font-mono text-sb-mute">
                      {exp.receiptNo || "-"}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-bold text-sb-orange whitespace-nowrap">
                      {formatBaht(exp.amountBaht)}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        disabled={deletingId === exp.id}
                        onClick={() => onDeleteExpense(exp)}
                        className="p-1.5 text-sb-mute hover:text-sb-orange"
                        aria-label="ลบรายการค่าใช้จ่าย"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="sb-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg">
            ค่าขนส่ง / ค่ากล่องจากใบ PO ({poShippingRows.length})
          </h2>
          <span className="text-xs text-sb-mute">ดึงอัตโนมัติจากใบสั่งซื้อที่ยังไม่ถูกยกเลิก</span>
        </div>
        {poShippingRows.length === 0 ? (
          <p className="text-sm text-sb-mute py-6 text-center">
            ยังไม่พบรายการค่าขนส่ง/ค่ากล่องในใบ PO ช่วงเวลานี้
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-sb-line text-xs text-sb-mute">
                  <th className="text-left py-2">วันที่</th>
                  <th className="text-left py-2">เลขที่ PO</th>
                  <th className="text-left py-2">ลูกค้า / เลขบิลโรงงาน</th>
                  <th className="text-right py-2">ค่าส่ง/กล่องโรงงาน</th>
                  <th className="text-right py-2">เก็บคืนลูกค้า</th>
                  <th className="text-right py-2">ร้านรับภาระสุทธิ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sb-line">
                {poShippingRows.map((po) => (
                  <tr key={po.id}>
                    <td className="py-2.5 pr-2 whitespace-nowrap text-xs text-sb-mute">
                      {formatDateTH(po.createdAt)}
                    </td>
                    <td className="py-2.5 pr-2 whitespace-nowrap">
                      <Link
                        href={`/admin/purchase-orders/${po.id}`}
                        className="font-mono font-bold text-sb-pink2 hover:underline"
                      >
                        {po.poNo}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-2 text-xs">
                      <p className="text-sb-ink">{po.customerName || po.supplierName}</p>
                      {po.supplierReceiptNo && (
                        <p className="text-sb-mute font-mono">บิล #{po.supplierReceiptNo}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-amber-300 whitespace-nowrap">
                      {formatBaht(po.supplierShippingBaht)}
                    </td>
                    <td className="py-2.5 px-2 text-right text-sb-ok whitespace-nowrap">
                      {formatBaht(po.customerShippingBaht)}
                    </td>
                    <td
                      className={`py-2.5 pl-2 text-right font-bold whitespace-nowrap ${
                        po.netShippingCostBaht > 0 ? "text-sb-orange" : "text-sb-ok"
                      }`}
                    >
                      {formatBaht(po.netShippingCostBaht)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
