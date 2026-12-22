"use client";

import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Plus } from "lucide-react";
import { DEFAULT_QUICK_PO_SUPPLIER, type CustomerType } from "@/domain/quick-po";
import { formatBaht } from "@/lib/format";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import { AdminModalShell } from "./AdminModalShell";
import { toDateInputValue, type PoProductOption } from "./po-ui-helpers";
import {
  buildCreateQuickPoFromSlipItems,
  buildNewQuickPoSlipRows,
  computeNewQuickPoSlipTotals,
  createEmptyNewQuickPoSlipRow,
  type EditableNewQuickPoSlipRow,
} from "./quick-po-slip-draft";
import { QuickPoSlipLineRow } from "./QuickPoSlipLineRow";
import { QuickPoSlipMetaColumn } from "./QuickPoSlipMetaColumn";
import {
  readFileAsDataUrl,
  requestCreateQuickPoFromSlip,
  requestParseSlipForNewQuickPo,
} from "./supplier-slip-api";

export function QuickPoSlipImportModal({
  productOptions,
  onClose,
  onCreated,
}: {
  productOptions: ReadonlyArray<PoProductOption>;
  onClose: () => void;
  onCreated: (created: PurchaseOrderDetailDto) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [slipUrl, setSlipUrl] = useState<string | null>(null);
  const [receiptNo, setReceiptNo] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerType, setCustomerType] = useState<CustomerType>("INDIVIDUAL");
  const [taxCompanyName, setTaxCompanyName] = useState("");
  const [expectedDate, setExpectedDate] = useState(() => toDateInputValue());
  const [shippingBaht, setShippingBaht] = useState(0);
  const [discountBaht, setDiscountBaht] = useState(0);
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<EditableNewQuickPoSlipRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ocrBanner, setOcrBanner] = useState<{ tone: "ok" | "warn"; title: string; warnings: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const preview = useMemo(
    () => computeNewQuickPoSlipTotals(rows, shippingBaht, discountBaht),
    [rows, shippingBaht, discountBaht]
  );

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    setParsing(true);
    try {
      const result = await requestParseSlipForNewQuickPo(await readFileAsDataUrl(file));
      if (!result.ok) return setErr(result.error);
      const { data } = result;
      setSlipUrl(data.supplierSlipUrl);
      if (data.parsed && data.matchResult) {
        if (data.parsed.receiptNo) setReceiptNo(data.parsed.receiptNo);
        if (data.parsed.customerName && !customerName.trim()) setCustomerName(data.parsed.customerName);
        if (data.parsed.customerPhone && !customerPhone.trim()) setCustomerPhone(data.parsed.customerPhone);
        setShippingBaht(data.matchResult.detectedShippingBaht);
        setDiscountBaht(data.parsed.discountBaht);
        setRows(buildNewQuickPoSlipRows(data.matchResult));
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

  async function handleCreate() {
    if (!customerName.trim()) return setErr("กรุณาระบุชื่อลูกค้า");
    if (customerType === "CORPORATE" && !taxCompanyName.trim()) {
      return setErr("ลูกค้านิติบุคคลกรุณาระบุชื่อบริษัทสำหรับออกใบกำกับภาษี");
    }
    if (preview.duplicateProductIds.length > 0) {
      return setErr("พบสินค้า SKU ที่ถูกเลือกซ้ำ กรุณาแก้ไขก่อนยืนยัน");
    }
    const items = buildCreateQuickPoFromSlipItems(rows);
    if (items.length === 0) return setErr("กรุณานำเข้ารายการสินค้าอย่างน้อย 1 รายการ");

    setErr(null);
    setSaving(true);
    const result = await requestCreateQuickPoFromSlip({
      supplierName: DEFAULT_QUICK_PO_SUPPLIER,
      expectedDate,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerType,
      taxCompanyName: customerType === "CORPORATE" ? taxCompanyName.trim() : "",
      note: note.trim(),
      supplierSlipUrl: slipUrl,
      supplierReceiptNo: receiptNo.trim(),
      supplierShippingBaht: Math.max(0, Number(shippingBaht) || 0),
      supplierDiscountBaht: Math.max(0, Number(discountBaht) || 0),
      items,
    });
    setSaving(false);
    if (!result.ok) return setErr(result.error);
    onCreated(result.purchaseOrder);
  }

  return (
    <AdminModalShell
      title="นำเข้าใบ Order ➔ เปิด Quick PO อัตโนมัติ"
      onClose={onClose}
      disableClose={parsing || saving}
      panelClassName="max-w-5xl max-h-[92vh] overflow-y-auto space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sb-bgDeep border border-sb-line p-3">
        <div className="text-xs text-sb-mute">
          อัปโหลดรูปบิล Ocha / สลิป Order — AI จะอ่านรายการทั้งหมด (รวมของแถม ≤ ฿1), แยกค่าขนส่ง/ค่ากล่องเป็นค่าใช้จ่าย และเปิด Quick PO พร้อมตั้งราคาขายทันที
        </div>
        <input ref={fileRef} type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
        <button type="button" disabled={parsing || saving} onClick={() => fileRef.current?.click()} className="sb-btn text-xs">
          {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
          {parsing ? "กำลังอ่านบิลด้วย AI..." : slipUrl ? "เปลี่ยนรูปใบ Order" : "อัปโหลดรูปใบ Order"}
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
        <QuickPoSlipMetaColumn
          slipUrl={slipUrl} customerName={customerName} customerPhone={customerPhone}
          receiptNo={receiptNo} expectedDate={expectedDate} customerType={customerType}
          taxCompanyName={taxCompanyName} note={note}
          onChangeCustomerName={setCustomerName} onChangeCustomerPhone={setCustomerPhone}
          onChangeReceiptNo={setReceiptNo} onChangeExpectedDate={setExpectedDate}
          onChangeCustomerType={setCustomerType} onChangeTaxCompanyName={setTaxCompanyName}
          onChangeNote={setNote}
        />

        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-cyan-300">
              รายการนำเข้า ({preview.catalogCount} SKU · {preview.customCount} อิสระ{preview.freebieCount > 0 ? ` · รวมของแถม ${preview.freebieCount}` : ""})
            </p>
            <button type="button" onClick={() => setRows((p) => [...p, createEmptyNewQuickPoSlipRow()])} className="sb-btn-dark text-xs py-1 px-2.5">
              <Plus className="w-3.5 h-3.5" /> เพิ่มรายการ
            </button>
          </div>
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {rows.map((row) => (
              <QuickPoSlipLineRow
                key={row.key}
                row={row}
                productOptions={productOptions}
                isDuplicateProduct={Boolean(row.action === "IMPORT_CATALOG" && row.matchedProductId && preview.duplicateProductIds.includes(row.matchedProductId))}
                onChange={(patch) => setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, ...patch } : r)))}
                onRemove={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
              />
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-sb-line text-xs">
            <label className="space-y-1">
              <span className="text-sb-mute">ค่าใช้จ่าย: ค่าขนส่ง/ค่ากล่อง (฿)</span>
              <input type="number" min={0} step="0.01" value={shippingBaht} onChange={(e) => setShippingBaht(Math.max(0, Number(e.target.value) || 0))} className="sb-input text-sm text-right" />
            </label>
            <label className="space-y-1">
              <span className="text-sb-mute">ส่วนลดท้ายบิลโรงงาน (฿)</span>
              <input type="number" min={0} step="0.01" value={discountBaht} onChange={(e) => setDiscountBaht(Math.max(0, Number(e.target.value) || 0))} className="sb-input text-sm text-right" />
            </label>
            <div className="rounded-xl bg-sb-bgDeep border border-sb-pink/40 p-2.5 space-y-1">
              <div className="flex justify-between text-sb-mute"><span>ค่าสินค้า:</span><span>{formatBaht(preview.itemsSubtotalBaht)}</span></div>
              {shippingBaht > 0 && <div className="flex justify-between text-amber-300"><span>+ ค่าขนส่ง/ค่ากล่อง:</span><span>{formatBaht(shippingBaht)}</span></div>}
              {discountBaht > 0 && <div className="flex justify-between text-sb-ok"><span>- ส่วนลดโรงงาน:</span><span>-{formatBaht(discountBaht)}</span></div>}
              <div className="flex justify-between font-bold text-sb-pink2 text-sm pt-1 border-t border-sb-line"><span>ต้นทุนสุทธิ:</span><span>{formatBaht(preview.netTotalCostBaht)}</span></div>
            </div>
          </div>
        </div>
      </div>

      {err && <p className="text-sm text-sb-orange font-semibold">{err}</p>}

      <div className="flex justify-end gap-2 pt-2 border-t border-sb-line">
        <button type="button" disabled={parsing || saving} onClick={onClose} className="sb-btn-dark text-sm">ยกเลิก</button>
        <button type="button" disabled={parsing || saving} onClick={handleCreate} className="sb-btn text-sm">
          {saving ? "กำลังสร้าง Quick PO..." : "ยืนยันเปิด Quick PO (พร้อมตั้งราคาขายลูกค้า)"}
        </button>
      </div>
    </AdminModalShell>
  );
}
