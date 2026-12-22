"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";
import { formatBaht } from "@/lib/format";
import type { AutoIncomeRowDto } from "@/services/cashflow.service";
import type { OperatingIncomeDto } from "@/services/income.service";
import { formatDateTH } from "./po-ui-helpers";

export function CashflowIncomeTables({
  manualIncomes,
  autoIncomeRows,
  deletingIncomeId,
  onDeleteIncome,
}: {
  manualIncomes: ReadonlyArray<OperatingIncomeDto>;
  autoIncomeRows: ReadonlyArray<AutoIncomeRowDto>;
  deletingIncomeId: string | null;
  onDeleteIncome: (income: OperatingIncomeDto) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="sb-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg">
            รายการรายรับอื่นๆ ที่บันทึกเอง ({manualIncomes.length})
          </h2>
          <span className="text-xs text-sb-mute">ขายหน้าร้าน ขายส่งนอกระบบ ค่าส่งเก็บเพิ่ม อื่นๆ</span>
        </div>
        {manualIncomes.length === 0 ? (
          <p className="text-sm text-sb-mute py-6 text-center">
            ยังไม่มีรายการรายรับอื่นๆ ในช่วงเวลานี้
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-sb-line text-xs text-sb-mute">
                  <th className="text-left py-2">วันที่</th>
                  <th className="text-left py-2">หมวดหมู่</th>
                  <th className="text-left py-2">รายการ / ผู้ชำระ</th>
                  <th className="text-left py-2">อ้างอิง</th>
                  <th className="text-right py-2">จำนวนเงิน</th>
                  <th className="text-right py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sb-line">
                {manualIncomes.map((inc) => (
                  <tr key={inc.id}>
                    <td className="py-2.5 pr-2 whitespace-nowrap text-xs text-sb-mute">
                      {formatDateTH(inc.incomeDate)}
                    </td>
                    <td className="py-2.5 pr-2 whitespace-nowrap text-xs">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-950/40 border border-emerald-700/40 text-emerald-200">
                        {inc.categoryLabel}
                      </span>
                    </td>
                    <td className="py-2.5 pr-2">
                      <p className="font-medium text-sb-ink">{inc.title}</p>
                      {(inc.payerName || inc.note) && (
                        <p className="text-xs text-sb-mute">
                          {[inc.payerName, inc.note].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 pr-2 text-xs font-mono text-sb-mute">
                      {inc.referenceNo || "-"}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-bold text-sb-ok whitespace-nowrap">
                      +{formatBaht(inc.amountBaht)}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        disabled={deletingIncomeId === inc.id}
                        onClick={() => onDeleteIncome(inc)}
                        className="p-1.5 text-sb-mute hover:text-sb-orange"
                        aria-label="ลบรายการรายรับ"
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
            รายรับอัตโนมัติจากออเดอร์ & Quick PO ({autoIncomeRows.length})
          </h2>
          <span className="text-xs text-sb-mute">
            ดึงเฉพาะรายการที่ยืนยันรับเงินแล้ว (PromptPay ชำระแล้ว / COD เคลียร์ยอดแล้ว / Quick PO โอนแล้ว)
          </span>
        </div>
        {autoIncomeRows.length === 0 ? (
          <p className="text-sm text-sb-mute py-6 text-center">
            ยังไม่พบรายรับจากออเดอร์ในช่วงเวลานี้
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-sb-line text-xs text-sb-mute">
                  <th className="text-left py-2">วันที่</th>
                  <th className="text-left py-2">เลขที่อ้างอิง</th>
                  <th className="text-left py-2">ลูกค้า / ช่องทาง</th>
                  <th className="text-right py-2">ค่าส่งในบิล</th>
                  <th className="text-right py-2">ยอดรับสุทธิ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sb-line">
                {autoIncomeRows.map((row) => (
                  <tr key={`${row.source}-${row.id}`}>
                    <td className="py-2.5 pr-2 whitespace-nowrap text-xs text-sb-mute">
                      {formatDateTH(row.date)}
                    </td>
                    <td className="py-2.5 pr-2 whitespace-nowrap">
                      <Link
                        href={row.linkHref}
                        className="font-mono font-bold text-sb-pink2 hover:underline"
                      >
                        {row.referenceNo}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-2 text-xs">
                      <p className="text-sb-ink">{row.customerName}</p>
                      <p className="text-sb-mute">{row.channelOrMethod}</p>
                    </td>
                    <td className="py-2.5 px-2 text-right text-xs text-sb-mute whitespace-nowrap">
                      {row.shippingBaht > 0 ? formatBaht(row.shippingBaht) : "-"}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-bold text-sb-ok whitespace-nowrap">
                      +{formatBaht(row.amountBaht)}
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
