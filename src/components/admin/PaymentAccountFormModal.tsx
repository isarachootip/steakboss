"use client";

import { useState } from "react";
import type { PaymentAccountInfo, PaymentAccountType } from "@/domain/payment-account";
import { AdminModalShell } from "./AdminModalShell";
import { ImageUploadField } from "./ImageUploadField";

const THAI_BANKS = [
  "ธนาคารกสิกรไทย (KBANK)",
  "ธนาคารไทยพาณิชย์ (SCB)",
  "ธนาคารกรุงไทย (KTB)",
  "ธนาคารกรุงเทพ (BBL)",
  "ธนาคารกรุงศรีอยุธยา (BAY)",
  "ธนาคารทหารไทยธนชาต (ttb)",
  "ธนาคารออมสิน (GSB)",
  "ธนาคารยูโอบี (UOB)",
];

interface PaymentAccountFormModalProps {
  initial?: PaymentAccountInfo | null;
  onClose: () => void;
  onSaved: (accounts: PaymentAccountInfo[], message: string) => void;
}

export function PaymentAccountFormModal({
  initial,
  onClose,
  onSaved,
}: PaymentAccountFormModalProps) {
  const isEdit = Boolean(initial);
  const [type, setType] = useState<PaymentAccountType>(initial?.type ?? "PROMPTPAY");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [bankName, setBankName] = useState(initial?.bankName ?? "");
  const [accountNumber, setAccountNumber] = useState(initial?.accountNumber ?? "");
  const [accountName, setAccountName] = useState(initial?.accountName ?? "");
  const [qrImageUrl, setQrImageUrl] = useState(initial?.qrImageUrl ?? "");
  const [isActive, setIsActive] = useState(initial?.isActive ?? false);
  const [isEnabled, setIsEnabled] = useState(initial?.isEnabled ?? true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const payload = {
        type,
        label,
        bankName: type === "BANK" ? bankName : "",
        accountNumber,
        accountName,
        qrImageUrl: type === "BANK" ? qrImageUrl : "",
        ...(isEdit && initial?.isActive ? {} : { isActive }),
        ...(isActive || initial?.isActive ? {} : { isEnabled }),
      };
      const url = isEdit ? `/api/admin/payment-accounts/${initial!.id}` : "/api/admin/payment-accounts";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { accounts?: PaymentAccountInfo[]; error?: string };
      if (!res.ok || !data.accounts) {
        setErr(data.error || "บันทึกบัญชีรับเงินไม่สำเร็จ");
        return;
      }
      onSaved(data.accounts, isEdit ? "อัปเดตบัญชีรับเงินแล้ว" : "เพิ่มบัญชีรับเงินสำเร็จ");
    } catch {
      setErr("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminModalShell
      title={isEdit ? "แก้ไขบัญชีรับเงิน" : "เพิ่มบัญชีรับเงิน / พร้อมเพย์"}
      onClose={onClose}
      disableClose={saving}
      panelClassName="max-w-lg max-h-[90vh] overflow-y-auto space-y-4"
    >
      {err && (
        <div className="rounded-xl bg-red-950/50 border border-sb-orange/50 px-3 py-2 text-xs text-sb-orange">
          {err}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-2">
          {(["PROMPTPAY", "BANK"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                type === t
                  ? "border-sb-pink bg-sb-pink/15 text-sb-pink2"
                  : "border-sb-line bg-sb-panel2 text-sb-mute"
              }`}
            >
              {t === "PROMPTPAY" ? "พร้อมเพย์ (สร้าง QR อัตโนมัติ)" : "บัญชีธนาคาร (โอนเลขบัญชี)"}
            </button>
          ))}
        </div>

        <label className="block">
          <span className="text-xs text-sb-mute">ชื่อเรียกในระบบ (ไม่บังคับ)</span>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={type === "PROMPTPAY" ? "เช่น พร้อมเพย์ อิศระ ชูทิพย์" : "เช่น กสิกรไทย ร้านสเต็กบอสส์"}
            className="sb-input mt-1"
          />
        </label>

        {type === "BANK" && (
          <label className="block">
            <span className="text-xs text-sb-mute">ชื่อธนาคาร *</span>
            <input
              required
              list="thai-bank-options"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="เลือกหรือพิมพ์ชื่อธนาคาร"
              className="sb-input mt-1"
            />
            <datalist id="thai-bank-options">
              {THAI_BANKS.map((bank) => (
                <option key={bank} value={bank} />
              ))}
            </datalist>
          </label>
        )}

        <label className="block">
          <span className="text-xs text-sb-mute">
            {type === "PROMPTPAY" ? "เลขพร้อมเพย์ (เบอร์ 10 หลัก หรือ Tax ID 13 หลัก) *" : "เลขที่บัญชีธนาคาร *"}
          </span>
          <input
            required
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder={type === "PROMPTPAY" ? "0636395619" : "123-4-56789-0"}
            className="sb-input mt-1 font-mono"
          />
        </label>

        <label className="block">
          <span className="text-xs text-sb-mute">ชื่อบัญชี (ใช้แสดงลูกค้าและตรวจสลิป) *</span>
          <input
            required
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="อิศระ ชูทิพย์"
            className="sb-input mt-1"
          />
        </label>

        {type === "BANK" && (
          <ImageUploadField
            label="รูป QR ของบัญชีธนาคาร (ไม่บังคับ)"
            value={qrImageUrl}
            onChange={setQrImageUrl}
            placeholder="อัปโหลดรูป QR จากแอปธนาคาร (ถ้ามี)"
            compact
          />
        )}

        {!initial?.isActive && (
          <label className="flex items-center gap-2 pt-1 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => {
                setIsActive(e.target.checked);
                if (e.target.checked) setIsEnabled(true);
              }}
              className="w-4 h-4 accent-sb-pink"
            />
            <span>ตั้งเป็นบัญชีหลักที่ใช้งานทันที (หน้าร้าน / LINE / Quick PO)</span>
          </label>
        )}

        {!isActive && !initial?.isActive && (
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={isEnabled}
              onChange={(e) => setIsEnabled(e.target.checked)}
              className="w-4 h-4 accent-sb-pink"
            />
            <span>เปิดรับตรวจสลิปอัตโนมัติสำหรับบัญชีนี้ด้วย</span>
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" disabled={saving} onClick={onClose} className="sb-btn-dark text-xs">
            ยกเลิก
          </button>
          <button type="submit" disabled={saving} className="sb-btn text-xs">
            {saving ? "กำลังบันทึก..." : isEdit ? "บันทึกการแก้ไข" : "เพิ่มบัญชี"}
          </button>
        </div>
      </form>
    </AdminModalShell>
  );
}
