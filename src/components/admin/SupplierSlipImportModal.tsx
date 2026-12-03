"use client";

import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Plus } from "lucide-react";
import { formatBaht } from "@/lib/format";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import { AdminModalShell } from "./AdminModalShell";
import {
  readFileAsDataUrl,
  requestImportSupplierSlip,
  requestParseSupplierSlip,
} from "./supplier-slip-api";
import {
  buildSlipRowsFromMatchResult,
  computeSlipImportPreviewTotals,
  createEmptyManualSlipRow,
  createInitialSlipRowsFromPo,
  type EditableSlipRow,
} from "./supplier-slip-draft";
import { SupplierSlipLineRow } from "./SupplierSlipLineRow";
import { SupplierSlipPreviewColumn } from "./SupplierSlipPreviewColumn";

export function SupplierSlipImportModal({
  order,
  onClose,
  onImported,
}: {
  order: PurchaseOrderDetailDto;
  onClose: () => void;
  onImported: (updated: PurchaseOrderDetailDto, msg: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [slipUrl, setSlipUrl] = useState<string | null>(order.supplierSlipUrl ?? null);
  const [receiptNo, setReceiptNo] = useState(order.supplierReceiptNo ?? "");
  const [shippingBaht, setShippingBaht] = useState(order.supplierShippingBaht ?? 0);
  const [discountBaht, setDiscountBaht] = useState(order.supplierDiscountBaht ?? 0);
  const [note, setNote] = useState(order.note ?? "");
  const [rows, setRows] = useState<EditableSlipRow[]>(() => createInitialSlipRowsFromPo(order.items));
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ocrBanner, setOcrBanner] = useState<{ tone: "ok" | "warn"; title: string; warnings: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const preview = useMemo(
    () => computeSlipImportPreviewTotals(rows, shippingBaht, discountBaht),
    [rows, shippingBaht, discountBaht]
  );

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    setParsing(true);
    try {
      const result = await requestParseSupplierSlip(order.id, await readFileAsDataUrl(file));
      if (!result.ok) return setErr(result.error);
      const { data } = result;
      setSlipUrl(data.supplierSlipUrl);
      if (data.parsed && data.matchResult) {
        if (data.parsed.receiptNo) setReceiptNo(data.parsed.receiptNo);
        setShippingBaht(data.matchResult.detectedShippingBaht);
        setDiscountBaht(data.parsed.discountBaht);
        setRows(buildSlipRowsFromMatchResult(data.matchResult, order.items));
        setOcrBanner({
          tone: data.matchResult.mathCheck.isBalanced ? "ok" : "warn",
          title: data.matchResult.mathCheck.isBalanced
            ? `${data.ocrMessage} · ตรวจสอบผลรวมตรง 100%`
            : `${data.ocrMessage} · กรุณาตรวจยอดก่อนยืนยัน`,
          warnings: data.matchResult.mathCheck.warnings,
        });
      } else {
        setOcrBanner({ tone: "warn", title: data.ocrMessage, warnings: [] });
      }
    } finally {
      setParsing(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleImport() {
    if (preview.duplicatePoItemIds.length > 0) {
      return setErr("พบรายการสินค้า PO ที่จับคู่ซ้ำ กรุณาแก้ไขก่อนยืนยัน");
    }
    const updatedItems = rows
      .filter((r) => r.action === "UPDATE_ITEM" && r.matchedPoItemId)
      .map((r) => ({ itemId: r.matchedPoItemId!, orderedQty: r.qty, unitCostBaht: r.unitCostBaht }));
    const addedItems = rows
      .filter((r) => r.action === "ADD_ITEM" && r.receiptName.trim())
      .map((r) => ({ productName: r.receiptName.trim(), unitLabel: r.unitLabel.trim() || "ชิ้น", itemNote: r.itemNote.trim(), orderedQty: r.qty, unitCostBaht: r.unitCostBaht }));
    if (updatedItems.length + addedItems.length === 0) return setErr("กรุณาเลือกนำเข้าราคาอย่างน้อย 1 รายการ");

    setErr(null);
    setSaving(true);
    const result = await requestImportSupplierSlip(order.id, {
      supplierSlipUrl: slipUrl,
      supplierReceiptNo: receiptNo.trim(),
      supplierShippingBaht: Number(shippingBaht) || 0,
      supplierDiscountBaht: Number(discountBaht) || 0,
      note: note.trim(),
      updatedItems,
      addedItems,
    });
    setSaving(false);
    if (!result.ok) return setErr(result.error);
    onImported(
      result.purchaseOrder,
      `นำเข้าสลิป Order ${receiptNo ? `(${receiptNo}) ` : ""}เรียบร้อยแล้ว — พร้อมตรวจสอบและกด Approve ส่งลูกค้า`
    );
  }

  return (
    <AdminModalShell
      title={`นำเข้าสลิป Order จากโรงงาน · ${order.poNo}`}
      onClose={onClose}
      disableClose={parsing || saving}
      panelClassName="max-w-5xl max-h-[92vh] overflow-y-auto space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sb-bgDeep border border-sb-line p-3">
        <div className="text-xs text-sb-mute">
          อัปโหลดรูปบิล Ocha / สลิป Order จากโรงงาน — AI จะช่วยอ่านรายการ จำนวน ต้นทุน ค่าส่ง และส่วนลดให้อัตโนมัติ
        </div>
        <input ref={fileRef} type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
        <button type="button" disabled={parsing || saving} onClick={() => fileRef.current?.click()} className="sb-btn text-xs">
          {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
          {parsing ? "กำลังอ่านบิลด้วย AI..." : slipUrl ? "เปลี่ยนรูปบิลโรงงาน" : "อัปโหลดรูปสลิป Order"}
        </button>
      </div>

      {ocrBanner && (
        <div className={`rounded-xl border p-3 text-xs space-y-1 ${ocrBanner.tone === "ok" ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200" : "border-amber-500/40 bg-amber-950/30 text-amber-200"}`}>
          <p className="font-bold inline-flex items-center gap-1.5">
            {ocrBanner.tone === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {ocrBanner.title}
          </p>
          {ocrBanner.warnings.map((w, i) => <p key={i}>• {w}</p>)}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <SupplierSlipPreviewColumn slipUrl={slipUrl} receiptNo={receiptNo} note={note} onChangeReceiptNo={setReceiptNo} onChangeNote={setNote} />

        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-cyan-300">รายการจากสลิป Order ({preview.updatedCount} แมตช์ PO · {preview.addedCount} เพิ่มใหม่)</p>
            <button type="button" onClick={() => setRows((p) => [...p, createEmptyManualSlipRow()])} className="sb-btn-dark text-xs py-1 px-2.5">
              <Plus className="w-3.5 h-3.5" /> เพิ่มรายการ
            </button>
          </div>
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {rows.map((row) => (
              <SupplierSlipLineRow
                key={row.key}
                row={row}
                poItems={order.items}
                isDuplicatePoTarget={Boolean(row.action === "UPDATE_ITEM" && row.matchedPoItemId && preview.duplicatePoItemIds.includes(row.matchedPoItemId))}
                onChange={(patch) => setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, ...patch } : r)))}
                onRemove={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
              />
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-sb-line text-xs">
            <label className="space-y-1">
              <span className="text-sb-mute">ค่าขนส่งโรงงาน (บาท)</span>
              <input type="number" min={0} step="0.01" value={shippingBaht} onChange={(e) => setShippingBaht(Math.max(0, Number(e.target.value) || 0))} className="sb-input text-sm text-right" />
            </label>
            <label className="space-y-1">
              <span className="text-sb-mute">ส่วนลดท้ายบิลโรงงาน (บาท)</span>
              <input type="number" min={0} step="0.01" value={discountBaht} onChange={(e) => setDiscountBaht(Math.max(0, Number(e.target.value) || 0))} className="sb-input text-sm text-right" />
            </label>
            <div className="rounded-xl bg-sb-bgDeep border border-sb-pink/40 p-2.5 space-y-1">
              <div className="flex justify-between text-sb-mute"><span>ค่าสินค้า:</span><span>{formatBaht(preview.itemsSubtotalBaht)}</span></div>
              {shippingBaht > 0 && <div className="flex justify-between text-sb-mute"><span>+ ค่าขนส่ง:</span><span>{formatBaht(shippingBaht)}</span></div>}
              {discountBaht > 0 && <div className="flex justify-between text-sb-ok"><span>- ส่วนลดโรงงาน:</span><span>-{formatBaht(discountBaht)}</span></div>}
              <div className="flex justify-between font-bold text-sb-pink2 text-sm pt-1 border-t border-sb-line"><span>ต้นทุนสุทธิ:</span><span>{formatBaht(preview.netTotalCostBaht)}</span></div>
            </div>
          </div>
        </div>
      </div>

      {err && <p className="text-sm text-sb-orange font-semibold">{err}</p>}

      <div className="flex justify-end gap-2 pt-2 border-t border-sb-line">
        <button type="button" disabled={parsing || saving} onClick={onClose} className="sb-btn-dark text-sm">ยกเลิก</button>
        <button type="button" disabled={parsing || saving} onClick={handleImport} className="sb-btn text-sm">
          {saving ? "กำลังบันทึก..." : "ยืนยันนำเข้าราคาเข้า PO (รอ Approve ส่งลูกค้า)"}
        </button>
      </div>
    </AdminModalShell>
  );
}
