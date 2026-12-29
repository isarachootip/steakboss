"use client";

import type {
  ProductStockMovementSummaryRow,
  StockMovementReportTotals,
} from "@/domain/stock-movement-report";

function fmt(n: number): string {
  return n.toLocaleString("th-TH");
}

function fmtSigned(n: number): string {
  if (n === 0) return "0";
  return `${n > 0 ? "+" : ""}${fmt(n)}`;
}

export function StockMovementReportTable({
  rows,
  totals,
}: {
  rows: readonly ProductStockMovementSummaryRow[];
  totals: StockMovementReportTotals;
}) {
  if (rows.length === 0) {
    return (
      <div className="sb-panel text-center text-sm text-sb-mute py-10">
        ไม่พบข้อมูลสินค้าตามเงื่อนไขที่เลือก
      </div>
    );
  }

  return (
    <div className="sb-panel p-0 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-sb-panel2 border-b border-sb-line text-sb-mute">
            <tr>
              <th className="text-left py-3 px-3.5 min-w-[210px]">สินค้า / SKU</th>
              <th className="text-right py-3 px-3 whitespace-nowrap">ยอดยกมา</th>
              <th className="text-right py-3 px-3 whitespace-nowrap text-sb-ok">รับเข้า PO</th>
              <th className="text-right py-3 px-3 whitespace-nowrap text-sb-ok">Adjust-IN</th>
              <th className="text-right py-3 px-3 whitespace-nowrap text-sb-orange">จ่ายออก Order</th>
              <th className="text-right py-3 px-3 whitespace-nowrap text-sb-orange">Adjust-OUT</th>
              <th className="text-right py-3 px-3 whitespace-nowrap">สุทธิ</th>
              <th className="text-right py-3 px-3.5 whitespace-nowrap">คงเหลือปลายงวด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sb-line">
            {rows.map((r) => (
              <tr key={r.productId} className="hover:bg-sb-panel2/50">
                <td className="py-2.5 px-3.5">
                  <div className="font-semibold text-sb-ink flex items-center gap-1.5">
                    <span>{r.name}</span>
                    {!r.isActive && (
                      <span className="px-1.5 py-0.5 rounded bg-sb-panel2 text-[10px] text-sb-mute">
                        ปิดขาย
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-sb-mute font-mono">
                    {r.sku} · {r.categoryName}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-sb-ink/90 whitespace-nowrap">
                  {fmt(r.openingStock)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-semibold text-sb-ok whitespace-nowrap">
                  {r.poIn > 0 ? `+${fmt(r.poIn)}` : <span className="text-sb-mute/60 font-normal">–</span>}
                </td>
                <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                  {r.totalAdjustInDisplay > 0 ? (
                    <div>
                      <span className="font-semibold text-sb-ok">+{fmt(r.totalAdjustInDisplay)}</span>
                      {r.orderReturnIn > 0 && (
                        <span className="block text-[10px] text-sb-mute">
                          คืน Order +{fmt(r.orderReturnIn)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-sb-mute/60">–</span>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-semibold text-sb-orange whitespace-nowrap">
                  {r.orderOut > 0 ? `-${fmt(r.orderOut)}` : <span className="text-sb-mute/60 font-normal">–</span>}
                </td>
                <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                  {r.totalAdjustOutDisplay > 0 ? (
                    <div>
                      <span className="font-semibold text-sb-orange">-{fmt(r.totalAdjustOutDisplay)}</span>
                      {r.poVoidOut > 0 && (
                        <span className="block text-[10px] text-sb-mute">
                          ยกเลิก PO -{fmt(r.poVoidOut)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-sb-mute/60">–</span>
                  )}
                </td>
                <td
                  className={`py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap ${
                    r.netDelta > 0
                      ? "text-sb-ok"
                      : r.netDelta < 0
                        ? "text-sb-orange"
                        : "text-sb-mute"
                  }`}
                >
                  {fmtSigned(r.netDelta)}
                </td>
                <td className="py-2.5 px-3.5 text-right font-mono font-bold whitespace-nowrap">
                  <span className={r.isLowStock ? "text-amber-300" : "text-sb-ink"}>
                    {fmt(r.closingStock)}
                  </span>
                  {r.isLowStock && (
                    <span className="block text-[10px] font-sans font-normal text-amber-300/80">
                      ต่ำกว่าเกณฑ์ ({r.lowStockThreshold})
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-sb-panel2/90 border-t-2 border-sb-line font-bold text-sb-ink">
            <tr>
              <td className="py-3 px-3.5">
                รวมทั้งหมด ({totals.productCount} สินค้า · {fmt(totals.movementCount)} รายการ)
              </td>
              <td className="py-3 px-3 text-right font-mono">{fmt(totals.openingStock)}</td>
              <td className="py-3 px-3 text-right font-mono text-sb-ok">
                {totals.poIn > 0 ? `+${fmt(totals.poIn)}` : "0"}
              </td>
              <td className="py-3 px-3 text-right font-mono text-sb-ok">
                {totals.totalAdjustInDisplay > 0 ? `+${fmt(totals.totalAdjustInDisplay)}` : "0"}
              </td>
              <td className="py-3 px-3 text-right font-mono text-sb-orange">
                {totals.orderOut > 0 ? `-${fmt(totals.orderOut)}` : "0"}
              </td>
              <td className="py-3 px-3 text-right font-mono text-sb-orange">
                {totals.totalAdjustOutDisplay > 0 ? `-${fmt(totals.totalAdjustOutDisplay)}` : "0"}
              </td>
              <td
                className={`py-3 px-3 text-right font-mono ${
                  totals.netDelta > 0
                    ? "text-sb-ok"
                    : totals.netDelta < 0
                      ? "text-sb-orange"
                      : "text-sb-mute"
                }`}
              >
                {fmtSigned(totals.netDelta)}
              </td>
              <td className="py-3 px-3.5 text-right font-mono">{fmt(totals.closingStock)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
