"use client";

import { useState } from "react";
import {
  INCOME_CATEGORIES,
  INCOME_CATEGORY_LABELS,
  type IncomeCategory,
} from "@/domain/cashflow";
import { AdminModalShell } from "./AdminModalShell";
import { requestCreateOperatingIncome } from "./cashflow-api";
import { toDateInputValue } from "./po-ui-helpers";

export function IncomeFormModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [incomeDate, setIncomeDate] = useState(() => toDateInputValue(new Date()));
  const [category, setCategory] = useState<IncomeCategory>("OFFLINE_SALE");
  const [title, setTitle] = useState("");
  const [payerName, setPayerName] = useState("");
  const [amountBaht, setAmountBaht] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const amount = Number(amountBaht);
    if (!title.trim()) return setErr("กรุณาระบุรายการรายรับ");
    if (!Number.isFinite(amount) || amount <= 0) {
      return setErr("กรุณาระบุจำนวนเงินมากกว่า 0 บาท");
    }

    setSaving(true);
    const res = await requestCreateOperatingIncome({
      incomeDate,
      category,
      title: title.trim(),
      payerName: payerName.trim(),
      amountBaht: amount,
      referenceNo: referenceNo.trim(),
      note: note.trim(),
    });
    setSaving(false);
    if (!res.ok) return setErr(res.error);
    onSaved();
  }

  return (
    <AdminModalShell
      title="บันทึกรายรับอื่นๆ"
      onClose={onClose}
      disableClose={saving}
      panelClassName="max-w-lg space-y-4"
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-sb-mute">วันที่รับเงิน *</span>
            <input
              type="date"
              value={incomeDate}
              onChange={(e) => setIncomeDate(e.target.value)}
              className="sb-input text-sm"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="text-sb-mute">หมวดหมู่รายรับ *</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as IncomeCategory)}
              className="sb-input text-sm"
            >
              {INCOME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {INCOME_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-sb-mute">รายการรายรับ *</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น ขายหน้าร้านเงินสด, ขายส่งร้านอาหาร, ค่าส่งเก็บเพิ่ม"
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
            <span className="text-sb-mute">เลขที่บิล / อ้างอิง</span>
            <input
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="ไม่บังคับ"
              className="sb-input text-sm"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-sb-mute">ลูกค้า / ผู้ชำระเงิน</span>
          <input
            value={payerName}
            onChange={(e) => setPayerName(e.target.value)}
            placeholder="เช่น คุณสมชาย, ร้านสเต็กข้างบ้าน"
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
            {saving ? "กำลังบันทึก..." : "บันทึกรายรับ"}
          </button>
        </div>
      </form>
    </AdminModalShell>
  );
}
