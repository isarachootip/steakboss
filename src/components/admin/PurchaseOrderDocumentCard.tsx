"use client";

import { PO_STATUS_LABELS } from "@/domain/purchase-order";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import { formatBaht, formatDateTimeTH } from "@/lib/format";
import {
  formatDateTH,
  isOverduePo,
  PO_STATUS_BADGE_STYLE,
} from "./po-ui-helpers";

export function PurchaseOrderDocumentCard({
  order,
  includeCost,
}: {
  order: PurchaseOrderDetailDto;
  includeCost: boolean;
}) {
  const overdue = isOverduePo(order.status, order.expectedDate);

  return (
    <section className="sb-panel space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sb-line pb-4">
        <div>
          <p className="text-xs text-sb-mute uppercase tracking-wider">
            Purchase Order · ใบสั่งซื้อสินค้า
          </p>
          <h1 className="font-mono font-extrabold text-3xl text-sb-pink2 mt-1">
            {order.poNo}
          </h1>
          <p className="text-sm mt-1">
            ผู้ขาย / โรงงาน: <strong className="text-sb-ink">{order.supplierName}</strong>
            {order.supplierReceiptNo && (
              <span className="ml-2 text-xs font-mono text-cyan-300">
                (บิลโรงงาน #{order.supplierReceiptNo})
              </span>
            )}
          </p>
          {order.sourceOrder ? (
            <p className="text-xs text-fuchsia-300 mt-1">
              Auto-PO จากออเดอร์ <span className="font-mono font-bold">{order.sourceOrder.orderNo}</span> · ลูกค้า: คุณ{order.sourceOrder.customerName} ({order.sourceOrder.customerPhone})
            </p>
          ) : order.customerName.trim() ? (
            <p className="text-xs text-indigo-300 mt-1">
              ลูกค้า: <strong className="text-sb-ink">{order.customerName}</strong>
              {order.customerPhone ? ` (${order.customerPhone})` : ""}
            </p>
          ) : null}
        </div>
        <div className="text-right space-y-1">
          <span
            className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${PO_STATUS_BADGE_STYLE[order.status]}`}
          >
            {PO_STATUS_LABELS[order.status]}
          </span>
          <p className={`text-sm ${overdue ? "text-sb-orange font-bold" : "text-sb-mute"}`}>
            กำหนดส่ง: {formatDateTH(order.expectedDate)} {overdue ? "(เลยกำหนด)" : ""}
          </p>
          <p className="text-xs text-sb-mute">สร้างเมื่อ: {formatDateTimeTH(order.createdAt)}</p>
          {order.approvedAt && (
            <p className="text-xs text-sb-ok">อนุมัติเมื่อ: {formatDateTimeTH(order.approvedAt)}</p>
          )}
        </div>
      </div>

      {(order.note || (includeCost && order.supplierSlipUrl)) && (
        <div className="flex flex-wrap items-start gap-3 bg-sb-bgDeep rounded-lg p-3 border border-sb-line">
          {includeCost && order.supplierSlipUrl && (
            <a
              href={order.supplierSlipUrl}
              target="_blank"
              rel="noreferrer"
              className="no-print shrink-0 block rounded-lg overflow-hidden border border-sb-line bg-black hover:border-sb-pink/60 transition"
              title="เปิดดูรูปใบ Order / บิลโรงงาน"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={order.supplierSlipUrl}
                alt="รูปใบ Order โรงงาน"
                className="w-20 h-20 object-cover"
              />
            </a>
          )}
          <div className="flex-1 min-w-[200px] space-y-1 text-xs">
            {order.note && (
              <p className="text-sb-mute whitespace-pre-line">หมายเหตุ: {order.note}</p>
            )}
            {includeCost && order.supplierSlipUrl && (
              <a
                href={order.supplierSlipUrl}
                target="_blank"
                rel="noreferrer"
                className="no-print inline-block text-cyan-300 hover:underline font-semibold"
              >
                เปิดดูรูปใบ Order / บิลโรงงานต้นฉบับ ↗
              </a>
            )}
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-sb-line text-sb-mute font-display">
              <th className="text-left py-2.5 pr-3">SKU</th>
              <th className="text-left py-2.5 pr-3">รายการสินค้า</th>
              <th className="text-right py-2.5 pr-3">สั่งซื้อ</th>
              <th className="text-right py-2.5 pr-3">รับแล้ว</th>
              <th className="text-right py-2.5 pr-3">ค้างรับ</th>
              <th className="text-right py-2.5 pr-3">สต็อกปัจจุบัน</th>
              {includeCost && <th className="text-right py-2.5 pr-3">ทุน/หน่วย</th>}
              {includeCost && <th className="text-right py-2.5">รวม</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-sb-line">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="py-3 pr-3">
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-sb-panel2 border border-sb-line text-sb-pink2 whitespace-nowrap">
                    {item.skuSnapshot}
                  </span>
                </td>
                <td className="py-3 pr-3 font-semibold">
                  <div>{item.productNameSnapshot}</div>
                  {item.itemNote && (
                    <div className="text-xs text-sb-mute font-normal">{item.itemNote}</div>
                  )}
                </td>
                <td className="py-3 pr-3 text-right font-bold">
                  {item.orderedQty}{" "}
                  <span className="text-xs font-normal text-sb-mute">{item.unitLabel}</span>
                </td>
                <td className="py-3 pr-3 text-right font-bold text-sb-ok">{item.receivedQty}</td>
                <td className="py-3 pr-3 text-right font-bold text-amber-300">{item.remainingQty}</td>
                <td className="py-3 pr-3 text-right text-sb-mute">{item.currentStockQty ?? "–"}</td>
                {includeCost && (
                  <td className="py-3 pr-3 text-right text-sb-mute">
                    {formatBaht(item.unitCostBaht ?? 0)}
                  </td>
                )}
                {includeCost && (
                  <td className="py-3 text-right font-bold">
                    {formatBaht(item.lineTotalBaht ?? 0)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            {includeCost && (order.supplierShippingBaht ?? 0) > 0 && (
              <tr className="border-t border-sb-line text-xs text-sb-mute">
                <td colSpan={7} className="pt-2 pr-3 text-right">ค่าขนส่งโรงงาน</td>
                <td className="pt-2 text-right font-semibold text-sb-ink">
                  +{formatBaht(order.supplierShippingBaht ?? 0)}
                </td>
              </tr>
            )}
            {includeCost && (order.supplierDiscountBaht ?? 0) > 0 && (
              <tr className="text-xs text-sb-ok">
                <td colSpan={7} className="pt-1 pr-3 text-right">ส่วนลดท้ายบิลโรงงาน</td>
                <td className="pt-1 text-right font-semibold">
                  -{formatBaht(order.supplierDiscountBaht ?? 0)}
                </td>
              </tr>
            )}
            <tr className="border-t-2 border-sb-line font-bold">
              <td colSpan={2} className="pt-3 text-sb-mute">
                รวมทั้งหมด ({order.lineCount} รายการ SKU)
              </td>
              <td className="pt-3 pr-3 text-right">{order.totalOrderedQty}</td>
              <td className="pt-3 pr-3 text-right text-sb-ok">{order.totalReceivedQty}</td>
              <td className="pt-3 pr-3 text-right text-amber-300">
                {Math.max(0, order.totalOrderedQty - order.totalReceivedQty)}
              </td>
              <td />
              {includeCost && <td />}
              {includeCost && (
                <td className="pt-3 text-right font-display text-lg text-sb-pink2">
                  {formatBaht(order.totalCostBaht ?? 0)}
                </td>
              )}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
