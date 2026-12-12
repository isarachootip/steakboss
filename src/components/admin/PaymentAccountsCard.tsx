"use client";

import { useState } from "react";
import { Building2, CheckCircle2, Pencil, Plus, QrCode, Trash2 } from "lucide-react";
import type { PaymentAccountInfo } from "@/domain/payment-account";
import { PaymentAccountFormModal } from "./PaymentAccountFormModal";

interface PaymentAccountsCardProps {
  initialAccounts: PaymentAccountInfo[];
  isOwner: boolean;
  onActiveAccountChanged?: (account: PaymentAccountInfo) => void;
}

export function PaymentAccountsCard({
  initialAccounts,
  isOwner,
  onActiveAccountChanged,
}: PaymentAccountsCardProps) {
  const [accounts, setAccounts] = useState<PaymentAccountInfo[]>(initialAccounts);
  const [modalAccount, setModalAccount] = useState<PaymentAccountInfo | null | undefined>(undefined);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function syncList(nextAccounts: PaymentAccountInfo[], msg: string) {
    setAccounts(nextAccounts);
    setNotice(msg);
    const active = nextAccounts.find((a) => a.isActive);
    if (active && onActiveAccountChanged) onActiveAccountChanged(active);
  }

  async function patchAccount(id: string, body: Record<string, unknown>, okMsg: string, failMsg: string) {
    setBusyId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/payment-accounts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { accounts?: PaymentAccountInfo[]; error?: string };
      if (res.ok && data.accounts) syncList(data.accounts, okMsg);
      else setNotice(data.error || failMsg);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(acc: PaymentAccountInfo) {
    if (!window.confirm(`ต้องการลบบัญชี "${acc.accountName}" (${acc.accountNumber}) ใช่หรือไม่?`)) return;
    setBusyId(acc.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/payment-accounts/${acc.id}`, { method: "DELETE" });
      const data = (await res.json()) as { accounts?: PaymentAccountInfo[]; error?: string };
      if (res.ok && data.accounts) syncList(data.accounts, `ลบบัญชี "${acc.accountName}" แล้ว`);
      else setNotice(data.error || "ลบบัญชีไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="sb-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg">บัญชีรับชำระเงิน (พร้อมเพย์ / บัญชีธนาคาร)</h2>
          <p className="text-xs text-sb-mute mt-0.5">
            เลือกสลับบัญชีหลักได้ทันที มีผลกับ QR หน้าร้าน, LINE Flex, Quick PO, แชทบอท และตรวจสลิปอัตโนมัติ
          </p>
        </div>
        {isOwner && (
          <button type="button" onClick={() => setModalAccount(null)} className="sb-btn text-xs">
            <Plus className="w-4 h-4" /> เพิ่มบัญชี / พร้อมเพย์
          </button>
        )}
      </div>

      {notice && (
        <div className="rounded-xl bg-sb-panel2 border border-sb-pink/40 px-3.5 py-2 text-xs text-sb-pink2">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {accounts.map((acc) => {
          const isBusy = busyId === acc.id;
          return (
            <div
              key={acc.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition ${
                acc.isActive
                  ? "border-emerald-500/60 bg-emerald-950/20"
                  : "border-sb-line bg-sb-panel2/60"
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {acc.type === "BANK" ? (
                    <Building2 className="w-4 h-4 text-amber-300 shrink-0" />
                  ) : (
                    <QrCode className="w-4 h-4 text-sb-pink2 shrink-0" />
                  )}
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sb-panel border border-sb-line">
                    {acc.type === "BANK" ? "บัญชีธนาคาร" : "PromptPay QR"}
                  </span>
                  {acc.isActive && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-sb-ok border border-emerald-500/40">
                      <CheckCircle2 className="w-3 h-3" /> บัญชีหลักที่ใช้งาน
                    </span>
                  )}
                </div>
                <p className="font-display font-bold text-base">{acc.label || acc.accountName}</p>
                {acc.type === "BANK" && acc.bankName && (
                  <p className="text-xs text-amber-200">{acc.bankName}</p>
                )}
                <p className="text-sm font-mono text-sb-ink">{acc.accountNumber}</p>
                <p className="text-xs text-sb-mute">ชื่อบัญชี: {acc.accountName}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sb-line/70">
                <div className="flex items-center gap-2">
                  {!acc.isActive && isOwner && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        patchAccount(
                          acc.id,
                          { isActive: true },
                          `เปลี่ยนบัญชีหลักเป็น "${acc.accountName}" (${acc.accountNumber}) แล้ว`,
                          "เปลี่ยนบัญชีหลักไม่สำเร็จ"
                        )
                      }
                      className="sb-btn text-xs px-3 py-1.5 min-h-[32px]"
                    >
                      ใช้บัญชีนี้
                    </button>
                  )}
                  {!acc.isActive && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-sb-mute cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!isOwner || isBusy}
                        checked={acc.isEnabled}
                        onChange={(e) =>
                          patchAccount(
                            acc.id,
                            { isEnabled: e.target.checked },
                            e.target.checked
                              ? `เปิดรับตรวจสลิปบัญชี ${acc.accountName} แล้ว`
                              : `ปิดรับตรวจสลิปบัญชี ${acc.accountName} แล้ว`,
                            "อัปเดตสถานะไม่สำเร็จ"
                          )
                        }
                        className="w-3.5 h-3.5 accent-sb-pink"
                      />
                      ตรวจสลิปได้
                    </label>
                  )}
                </div>

                {isOwner && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setModalAccount(acc)}
                      className="sb-btn-dark text-xs px-2.5 py-1.5 min-h-[32px]"
                      title="แก้ไข"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || accounts.length <= 1}
                      onClick={() => handleDelete(acc)}
                      className="sb-btn-dark text-xs px-2.5 py-1.5 min-h-[32px] text-sb-orange disabled:opacity-40"
                      title="ลบ"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {modalAccount !== undefined && (
        <PaymentAccountFormModal
          initial={modalAccount}
          onClose={() => setModalAccount(undefined)}
          onSaved={(nextAccounts, msg) => {
            setModalAccount(undefined);
            syncList(nextAccounts, msg);
          }}
        />
      )}
    </div>
  );
}
