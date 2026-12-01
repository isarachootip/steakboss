"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { DEFAULT_QUICK_PO_SUPPLIER, type CustomerType } from "@/domain/quick-po";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import { toDateInputValue, type PoProductOption } from "./po-ui-helpers";
import { PoProductSearchPicker } from "./PoProductSearchPicker";

interface QuickDraftRow {
  key: string;
  productId: string | null;
  customName: string;
  orderedQty: number;
  unitLabel: string;
  itemNote: string;
}

function createEmptyCustomRow(): QuickDraftRow {
  return {
    key: `custom-${Math.random().toString(36).slice(2, 9)}`,
    productId: null,
    customName: "",
    orderedQty: 1,
    unitLabel: "แพ็ค",
    itemNote: "",
  };
}

export function QuickPoCreateModal({
  productOptions,
  onClose,
  onSaved,
}: {
  productOptions: PoProductOption[];
  onClose: () => void;
  onSaved: (poId: string, poNo: string) => Promise<void>;
}) {
  const [supplierName, setSupplierName] = useState(DEFAULT_QUICK_PO_SUPPLIER);
  const [expectedDate, setExpectedDate] = useState(toDateInputValue());
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerType, setCustomerType] = useState<CustomerType>("INDIVIDUAL");
  const [taxCompanyName, setTaxCompanyName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [taxAddress, setTaxAddress] = useState("");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<QuickDraftRow[]>([createEmptyCustomRow()]);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedProductIds = useMemo(
    () =>
      new Set(
        rows.map((r) => r.productId).filter((id): id is string => Boolean(id))
      ),
    [rows]
  );

  function addCatalogRow(prod: PoProductOption) {
    if (rows.some((r) => r.productId === prod.id)) {
      setErr(`สินค้า ${prod.sku} อยู่ในรายการแล้ว`);
      return;
    }
    setErr(null);
    setRows((prev) => [
      ...prev.filter((r) => r.productId !== null || r.customName.trim().length > 0),
      {
        key: `prod-${prod.id}`,
        productId: prod.id,
        customName: `${prod.sku} · ${prod.name}`,
        orderedQty: 1,
        unitLabel: "แพ็ค",
        itemNote: "",
      },
    ]);
  }

  function addCustomRow(customName = "") {
    setErr(null);
    setRows((prev) => [
      ...prev.filter((r) => r.productId !== null || r.customName.trim().length > 0 || !customName),
      {
        ...createEmptyCustomRow(),
        customName,
      },
    ]);
  }

  function updateRow(key: string, patch: Partial<QuickDraftRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function removeRow(key: string) {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const cleaned = rows.filter(
      (r) => Boolean(r.productId) || r.customName.trim().length > 0
    );
    if (cleaned.length === 0) {
      setErr("กรุณาเพิ่มรายการสินค้าอย่างน้อย 1 รายการ");
      return;
    }
    setSaving(true);
    const res = await fetch("/api/admin/purchase-orders/quick", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierName,
        expectedDate,
        customerName,
        customerPhone,
        customerType,
        taxCompanyName,
        taxId,
        taxAddress,
        note,
        items: cleaned.map((r) => ({
          productId: r.productId,
          customName: r.productId ? "" : r.customName.trim(),
          orderedQty: Number(r.orderedQty),
          unitLabel: r.unitLabel.trim() || "แพ็ค",
          itemNote: r.itemNote.trim(),
        })),
      }),
    });
    const data = (await res.json()) as {
      purchaseOrder?: PurchaseOrderDetailDto;
      error?: string;
    };
    setSaving(false);
    if (!res.ok || !data.purchaseOrder) {
      setErr(data.error || "สร้าง Quick PO ไม่สำเร็จ");
      return;
    }
    await onSaved(data.purchaseOrder.id, data.purchaseOrder.poNo);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 grid place-items-center p-4 overflow-y-auto">
      <form
        onSubmit={onSubmit}
        className="sb-panel w-full max-w-4xl max-h-[92vh] overflow-y-auto space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-xl">
              เปิด Quick PO ขอราคาจาก SteakBoss
            </h2>
            <p className="text-xs text-sb-mute">
              กรอกรายการแบบเร็ว (เลือกจากสินค้าในระบบหรือพิมพ์เพิ่มเองได้) เพื่อสร้างลิงก์ส่งให้ SteakBoss ใส่ราคา
            </p>
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-full bg-sb-panel2 grid place-items-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1 font-semibold">
            <span>ชื่อลูกค้า *</span>
            <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="เช่น คุณสมชาย / ร้าน..." className="sb-input text-sm" />
          </label>
          <label className="space-y-1 font-semibold">
            <span>เบอร์โทรลูกค้า</span>
            <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="08x-xxx-xxxx" className="sb-input text-sm" />
          </label>
          <label className="space-y-1 font-semibold">
            <span>ส่งขอราคาที่ *</span>
            <input required value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className="sb-input text-sm" />
          </label>
          <label className="space-y-1 font-semibold">
            <span>วันที่ต้องการรับของ *</span>
            <input required type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} className="sb-input text-sm" />
          </label>
        </div>

        <div className="rounded-xl bg-sb-bgDeep border border-sb-line p-3 space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            <span>ประเภทลูกค้า / VAT:</span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" checked={customerType === "INDIVIDUAL"} onChange={() => setCustomerType("INDIVIDUAL")} />
              <span>บุคคลธรรมดา (ไม่มี VAT)</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-sb-pink2">
              <input type="radio" checked={customerType === "CORPORATE"} onChange={() => setCustomerType("CORPORATE")} />
              <span>นิติบุคคล (VAT 7%)</span>
            </label>
          </div>
          {customerType === "CORPORATE" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input required value={taxCompanyName} onChange={(e) => setTaxCompanyName(e.target.value)} placeholder="ชื่อบริษัทสำหรับใบกำกับภาษี *" className="sb-input text-sm" />
              <input value={taxId} onChange={(e) => setTaxId(e.target.value)} placeholder="เลขประจำตัวผู้เสียภาษี 13 หลัก" className="sb-input text-sm" />
              <input value={taxAddress} onChange={(e) => setTaxAddress(e.target.value)} placeholder="ที่อยู่ออกใบกำกับภาษี" className="sb-input text-sm" />
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="rounded-xl bg-sb-bgDeep/60 border border-sb-line p-3 space-y-2.5">
            <PoProductSearchPicker
              productOptions={productOptions}
              selectedProductIds={selectedProductIds}
              onSelectProduct={addCatalogRow}
              onAddCustom={(name) => addCustomRow(name)}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => addCustomRow("")}
                className="sb-btn-dark text-xs text-sb-pink2"
              >
                <Plus className="w-3.5 h-3.5" /> เพิ่มรายการพิมพ์เอง (Free-text)
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {rows.map((row, idx) => (
              <div key={row.key} className="grid grid-cols-12 gap-2 items-center bg-sb-bgDeep p-2 rounded-lg border border-sb-line">
                <span className="col-span-1 text-center text-xs text-sb-mute font-mono">{idx + 1}</span>
                <input
                  disabled={Boolean(row.productId)}
                  value={row.customName}
                  onChange={(e) => updateRow(row.key, { customName: e.target.value })}
                  placeholder="ชื่อสินค้า / รายการที่ต้องการสั่ง..."
                  className="col-span-5 sb-input text-sm disabled:opacity-80"
                />
                <input
                  type="number"
                  min={1}
                  value={row.orderedQty}
                  onChange={(e) => updateRow(row.key, { orderedQty: Math.max(1, Number(e.target.value)) })}
                  className="col-span-2 sb-input text-sm text-right"
                />
                <input
                  value={row.unitLabel}
                  onChange={(e) => updateRow(row.key, { unitLabel: e.target.value })}
                  placeholder="หน่วย"
                  className="col-span-1 sb-input text-xs text-center"
                />
                <input
                  value={row.itemNote}
                  onChange={(e) => updateRow(row.key, { itemNote: e.target.value })}
                  placeholder="หมายเหตุแถวนี้"
                  className="col-span-2 sb-input text-xs"
                />
                <button type="button" onClick={() => removeRow(row.key)} className="col-span-1 text-sb-orange hover:opacity-80 grid place-items-center">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="หมายเหตุเพิ่มเติมถึง SteakBoss (ไม่บังคับ)" className="sb-input text-sm" />

        {err && <p className="text-sm text-sb-orange font-semibold">{err}</p>}

        <div className="flex justify-end gap-2 pt-2 border-t border-sb-line">
          <button type="button" onClick={onClose} className="sb-btn-ghost text-sm">ยกเลิก</button>
          <button type="submit" disabled={saving} className="sb-btn text-sm">
            {saving ? "กำลังสร้าง..." : "สร้าง Quick PO & รับลิงก์ส่ง SteakBoss"}
          </button>
        </div>
      </form>
    </div>
  );
}
