"use client";

import Link from "next/link";
import type { EnrichedStockMovementRow } from "@/domain/stock-movement";
import { formatDateTimeTH } from "@/lib/format";

export function StockMovementTable({
  movements,
  onNavigate,
}: {
  movements: readonly EnrichedStockMovementRow[];
  onNavigate: () => void;
}) {
  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-sb-panel2 border-b border-sb-line text-sb-mute">
        <tr>
          <th className="text-left py-2.5 px-3">วันที่/เวลา</th>
          <th className="text-left py-2.5 px-3">ประเภท</th>
          <th className="text-left py-2.5 px-3">เอกสาร (PO / Order)</th>
          <th className="text-right py-2.5 px-3">เข้า (IN)</th>
          <th className="text-right py-2.5 px-3">ออก (OUT)</th>
          <th className="text-right py-2.5 px-3">คงเหลือ</th>
          <th className="text-left py-2.5 px-3">เหตุผล / ผู้ทำรายการ</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-sb-line">
        {movements.map((m) => (
          <tr key={m.id} className="hover:bg-sb-panel2/50">
            <td className="py-2.5 px-3 whitespace-nowrap text-sb-mute">
              {formatDateTimeTH(m.createdAt)}
            </td>
            <td className="py-2.5 px-3 whitespace-nowrap">
              <span
                className={`px-2 py-0.5 rounded-full font-semibold ${
                  m.direction === "IN"
                    ? "bg-sb-ok/15 text-sb-ok"
                    : "bg-sb-orange/15 text-sb-orange"
                }`}
              >
                {m.typeLabel}
              </span>
            </td>
            <td className="py-2.5 px-3 whitespace-nowrap font-mono">
              {m.referenceLabel && m.referenceHref ? (
                <Link
                  href={m.referenceHref}
                  onClick={onNavigate}
                  className="text-sb-pink2 hover:underline"
                >
                  {m.referenceLabel}
                </Link>
              ) : (
                <span className="text-sb-mute">–</span>
              )}
            </td>
            <td className="py-2.5 px-3 text-right font-bold text-sb-ok whitespace-nowrap">
              {m.inQty > 0 ? `+${m.inQty}` : "–"}
            </td>
            <td className="py-2.5 px-3 text-right font-bold text-sb-orange whitespace-nowrap">
              {m.outQty > 0 ? `-${m.outQty}` : "–"}
            </td>
            <td className="py-2.5 px-3 text-right font-bold text-sb-ink whitespace-nowrap">
              {m.balanceAfter}
            </td>
            <td className="py-2.5 px-3 text-sb-mute">
              <span>{m.reason || "–"}</span>
              {m.actorName && (
                <span className="block text-[10px] text-sb-mute/70">
                  โดย {m.actorName}
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
