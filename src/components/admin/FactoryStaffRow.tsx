"use client";

import { useState } from "react";
import { KeyRound, Power } from "lucide-react";
import { PasswordInput } from "@/components/ui/PasswordInput";

export interface FactoryStaffItem {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
}

export function FactoryStaffRow({
  staff,
  onUpdated,
}: {
  staff: FactoryStaffItem;
  onUpdated: (msg: string) => Promise<void>;
}) {
  const [editingPass, setEditingPass] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function patchStaff(payload: { isActive?: boolean; password?: string }, okMsg: string) {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/admin/factories/staff/${staff.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErr(json.error || "อัปเดตบัญชีโรงงานไม่สำเร็จ");
        return;
      }
      setEditingPass(false);
      setNewPassword("");
      await onUpdated(okMsg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg bg-sb-panel2/60 border border-sb-line/70 px-2.5 py-2 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-sb-ink truncate">{staff.name}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                staff.isActive
                  ? "bg-sb-ok/15 text-sb-ok"
                  : "bg-red-500/20 text-red-300"
              }`}
            >
              {staff.isActive ? "ใช้งาน" : "ระงับ"}
            </span>
          </div>
          <p className="text-[11px] text-sb-mute truncate">{staff.email || "-"}</p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setEditingPass((v) => !v);
              setErr("");
            }}
            className="sb-btn-dark text-[11px] px-2 py-1"
          >
            <KeyRound className="w-3 h-3" /> รีเซ็ตรหัส
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void patchStaff(
                { isActive: !staff.isActive },
                staff.isActive
                  ? `ระงับบัญชี ${staff.name} แล้ว`
                  : `เปิดใช้งานบัญชี ${staff.name} แล้ว`
              )
            }
            className={`sb-btn-dark text-[11px] px-2 py-1 ${
              staff.isActive ? "text-red-300" : "text-sb-ok"
            }`}
          >
            <Power className="w-3 h-3" /> {staff.isActive ? "ระงับ" : "เปิดใช้"}
          </button>
        </div>
      </div>

      {editingPass && (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-sb-line/60">
          <PasswordInput
            minLength={6}
            autoComplete="new-password"
            placeholder="รหัสผ่านใหม่ (6+ ตัว)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            wrapperClassName="flex-1 min-w-[160px]"
            className="text-xs min-h-[34px] py-1"
          />
          <button
            type="button"
            disabled={busy || newPassword.length < 6}
            onClick={() =>
              void patchStaff(
                { password: newPassword },
                `ตั้งรหัสผ่านใหม่ให้ ${staff.name} เรียบร้อยแล้ว`
              )
            }
            className="sb-btn-pink text-[11px] px-3 min-h-[34px]"
          >
            บันทึก
          </button>
        </div>
      )}

      {err && <p className="text-[11px] text-red-400">{err}</p>}
    </div>
  );
}
