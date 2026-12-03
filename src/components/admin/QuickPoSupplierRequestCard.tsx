"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  FileUp,
  MessageSquareText,
} from "lucide-react";
import { formatPoForSupplierLineText } from "@/domain/po-text-formatter";
import { canSupplierSubmitPrice } from "@/domain/quick-po";
import { formatBaht, formatDateTimeTH } from "@/lib/format";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";

export function QuickPoSupplierRequestCard({
  order,
  supplierUrl,
  canManage,
  onOpenSlipImport,
}: {
  order: PurchaseOrderDetailDto;
  supplierUrl: string | null;
  canManage: boolean;
  onOpenSlipImport: () => void;
}) {
  const [copiedKey, setCopiedKey] = useState<"link" | "text" | null>(null);
  const [showTextPreview, setShowTextPreview] = useState(false);

  const canImportSlip =
    canManage && canSupplierSubmitPrice(order.status, order.supplierPricingLockedAt);
  const supplierOrderText = formatPoForSupplierLineText({
    poNo: order.poNo,
    supplierName: order.supplierName,
    expectedDate: order.expectedDate,
    note: order.note,
    items: order.items,
  });

  async function copyContent(key: "link" | "text", value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  return (
    <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-3 space-y-2.5">
      <p className="text-xs font-bold text-indigo-300">
        1. ขอราคาจากโรงงาน SteakBoss (เลือกส่งลิงก์ หรือ Copy ข้อความ)
      </p>

      {supplierUrl && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-sb-mute">
            ทางเลือก A · ส่งลิงก์ให้โรงงานกรอกราคาเอง
          </p>
          <p className="text-xs font-mono text-sb-mute truncate">{supplierUrl}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyContent("link", supplierUrl)}
              className="sb-btn-dark text-xs"
            >
              {copiedKey === "link" ? (
                <Check className="w-3.5 h-3.5 text-sb-ok" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedKey === "link" ? "คัดลอกลิงก์แล้ว" : "Copy ลิงก์ส่ง LINE"}
            </button>
            <a
              href={supplierUrl}
              target="_blank"
              rel="noreferrer"
              className="sb-btn-ghost text-xs inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" /> เปิดดู
            </a>
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-sb-line space-y-1.5">
        <p className="text-[11px] font-semibold text-cyan-300">
          ทางเลือก B · ส่งข้อความสั่งของ ➔ นำเข้าสลิป Order จากโรงงาน
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => copyContent("text", supplierOrderText)}
            className="sb-btn-dark text-xs text-cyan-200 border-cyan-500/40"
          >
            {copiedKey === "text" ? (
              <Check className="w-3.5 h-3.5 text-sb-ok" />
            ) : (
              <MessageSquareText className="w-3.5 h-3.5" />
            )}
            {copiedKey === "text" ? "คัดลอกข้อความแล้ว" : "Copy ข้อความสั่งของ"}
          </button>
          <button
            type="button"
            onClick={() => setShowTextPreview((v) => !v)}
            className="sb-btn-ghost text-xs inline-flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" />
            {showTextPreview ? "ซ่อนตัวอย่าง" : "ดูข้อความ"}
          </button>
          {canImportSlip && (
            <button
              type="button"
              onClick={onOpenSlipImport}
              className="sb-btn text-xs"
            >
              <FileUp className="w-3.5 h-3.5" />
              {order.supplierSlipUrl ? "นำเข้าสลิป Order ใหม่" : "นำเข้าสลิป Order (AI อ่านบิล)"}
            </button>
          )}
        </div>

        {showTextPreview && (
          <pre className="mt-2 rounded-lg bg-sb-panel border border-sb-line p-2.5 text-[11px] text-sb-ink whitespace-pre-wrap font-sans max-h-48 overflow-y-auto">
            {supplierOrderText}
          </pre>
        )}
      </div>

      {order.supplierSubmittedByName && (
        <p className="text-xs text-sb-ok pt-1 border-t border-sb-line/60">
          ยืนยันราคาล่าสุดโดย: {order.supplierSubmittedByName}{" "}
          {order.supplierSubmittedAt ? `(${formatDateTimeTH(order.supplierSubmittedAt)})` : ""}
        </p>
      )}

      {(order.supplierSlipUrl || order.supplierReceiptNo) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sb-panel2 border border-sb-line px-2.5 py-1.5 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-sb-ink">
              เอกสารสลิป Order{order.supplierReceiptNo ? ` #${order.supplierReceiptNo}` : ""}
            </p>
            {(order.supplierDiscountBaht ?? 0) > 0 && (
              <p className="text-[11px] text-sb-ok">
                ส่วนลดโรงงาน: -{formatBaht(order.supplierDiscountBaht ?? 0)}
              </p>
            )}
          </div>
          {order.supplierSlipUrl && (
            <a
              href={order.supplierSlipUrl}
              target="_blank"
              rel="noreferrer"
              className="sb-btn-ghost text-xs inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" /> ดูรูปบิล
            </a>
          )}
        </div>
      )}
    </div>
  );
}
