"use client";

import { useState } from "react";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
} from "@/domain/expense";
import { AdminModalShell } from "./AdminModalShell";
import { requestCreateOperatingExpense } from "./expense-report-api";
import { toDateInputValue } from "./po-ui-helpers";

export function ExpenseFormModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [expenseDate, setExpenseDate] = useState(() => toDateInputValue(new Date()));
  const [category, setCategory] = useState<ExpenseCategory>("PACKAGING");
  const [title, setTitle] = useState("");
  const [vendorName, setVendorName] = useState("");
  const [amountBaht, setAmountBaht] = useState("");
  const [receiptNo, setReceiptNo] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const amount = Number(amountBaht);
    if (!title.trim()) return setErr("กรุณาระบุรายการค่าใช้จ่าย");
    if (!Number.isFinite(amount) || amount <= 0) return setErr("กรุณาระบุจำนวนเงินมากกว่า 0 บาท");

    setSaving(true);
    const res = await requestCreateOperatingExpense({
      expenseDate,
      category,
      title: title.trim(),
      vendorName: vendorName.trim(),
      amountBaht: amount,
      receiptNo: receiptNo.trim(),
      note: note.trim(),
    });
    setSaving(false);
    if (!res.ok) return setErr(res.error);
    onSaved();
  }

  return (
    <AdminModalShell
      title="บันทึกค่าใช้จ่ายนอก PO"
      onClose={onClose}
      disableClose={saving}
      panelClassName="max-w-lg space-y-4"
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-sb-mute">วันที่ *</span>
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="sb-input text-sm"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="text-sb-mute">หมวดหมู่ *</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="sb-input text-sm"
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {EXPENSE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-sb-mute">รายการค่าใช้จ่าย *</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น ลังโฟม+เจลเย็น 30 ชุด, ค่ารถเย็นส่งลูกค้า"
            className="sb-input text-sm"
            required
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-sb-mute">จำนวนเงิน (บาท) *</span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amountBaht}
              onChange={(e) => setAmountBaht(e.target.value)}
              placeholder="0.00"
              className="sb-input text-sm text-right"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="text-sb-mute">เลขที่บิล / ใบเสร็จ</span>
            <input
              value={receiptNo}
              onChange={(e) => setReceiptNo(e.target.value)}
              placeholder="ไม่บังคับ"
              className="sb-input text-sm"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-sb-mute">ร้านค้า / บริษัทขนส่ง</span>
          <input
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            placeholder="เช่น Inter Express, ร้านลังโฟม"
            className="sb-input text-sm"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sb-mute">หมายเหตุ</span>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="sb-input text-sm"
          />
        </label>

        {err && <p className="text-sm text-sb-orange font-semibold">{err}</p>}

        <div className="flex justify-end gap-2 pt-2 border-t border-sb-line">
          <button type="button" disabled={saving} onClick={onClose} className="sb-btn-dark text-sm">
            ยกเลิก
          </button>
          <button type="submit" disabled={saving} className="sb-btn text-sm">
            {saving ? "กำลังบันทึก..." : "บันทึกค่าใช้จ่าย"}
          </button>
        </div>
      </form>
    </AdminModalShell>
  );
}
