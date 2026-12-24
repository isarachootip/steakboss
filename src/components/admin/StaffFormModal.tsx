"use client";

import { useState } from "react";
import { STAFF_ROLE_META } from "@/domain/staff-policy";
import type { StaffMemberDto, StaffRole } from "@/schemas/staff.schema";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { AdminModalShell } from "./AdminModalShell";

export function StaffFormModal({
  member,
  dcs,
  isSelf,
  onClose,
  onSaved,
}: {
  member: StaffMemberDto | null;
  dcs: Array<{ id: string; code: string; name: string }>;
  isSelf: boolean;
  onClose: () => void;
  onSaved: (saved: StaffMemberDto, isNew: boolean) => void;
}) {
  const [name, setName] = useState(member?.name ?? "");
  const [email, setEmail] = useState(member?.email ?? "");
  const [phone, setPhone] = useState(member?.phone ?? "");
  const [role, setRole] = useState<StaffRole>(member?.role ?? "ADMIN");
  const [dcId, setDcId] = useState(member?.dcId ?? dcs[0]?.id ?? "");
  const [password, setPassword] = useState("");
  const [isActive, setIsActive] = useState(member?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const url = member ? `/api/admin/staff/${member.id}` : "/api/admin/staff";
      const normalizedDcId = role === "OWNER" ? null : dcId || null;
      const payload = {
        name,
        email,
        phone: phone.trim() ? phone.trim() : null,
        role,
        dcId: normalizedDcId,
        isActive,
        ...(!member || password.trim() ? { password } : {}),
      };
      const res = await fetch(url, {
        method: member ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { member?: StaffMemberDto; error?: string };
      if (!res.ok || !data.member) {
        setErr(data.error || "บันทึกข้อมูลพนักงานไม่สำเร็จ");
        return;
      }
      onSaved(data.member, !member);
    } catch {
      setErr("การเชื่อมต่อขัดข้อง กรุณาลองใหม่อีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminModalShell
      title={member ? "แก้ไขบัญชีพนักงาน & สิทธิ์" : "เพิ่มพนักงานหลังบ้านใหม่"}
      onClose={onClose}
      disableClose={saving}
      panelClassName="max-w-lg space-y-4"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <label className="block text-sm">
          <span className="text-xs font-semibold text-sb-mute">ชื่อ-นามสกุล / ชื่อแสดง</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เช่น แอดมินน้องพลอย"
            className="sb-input mt-1 text-sm"
          />
        </label>

        <label className="block text-sm">
          <span className="text-xs font-semibold text-sb-mute">อีเมลสำหรับเข้าสู่ระบบ</span>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@steakboss.local"
            className="sb-input mt-1 text-sm"
          />
        </label>

        <label className="block text-sm">
          <span className="text-xs font-semibold text-sb-mute">เบอร์โทร (ไม่บังคับ)</span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0812345678"
            className="sb-input mt-1 text-sm"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-xs font-semibold text-sb-mute">ระดับสิทธิ์ (Role)</span>
            <select
              value={role}
              disabled={isSelf}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="sb-input mt-1 text-sm disabled:opacity-60"
            >
              {STAFF_ROLE_META.map((item) => (
                <option key={item.role} value={item.role}>{item.label}</option>
              ))}
            </select>
          </label>

          {role !== "OWNER" && (
            <label className="block text-sm">
              <span className="text-xs font-semibold text-sb-mute">ประจำศูนย์กระจายสินค้า (DC)</span>
              <select
                value={dcId}
                onChange={(e) => setDcId(e.target.value)}
                className="sb-input mt-1 text-sm"
              >
                <option value="">— ไม่จำกัด DC —</option>
                {dcs.map((dc) => (
                  <option key={dc.id} value={dc.id}>{dc.code} · {dc.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p className="text-[11px] text-sb-mute -mt-1">
          {STAFF_ROLE_META.find((m) => m.role === role)?.summary}
        </p>

        <label className="block text-sm">
          <span className="text-xs font-semibold text-sb-mute">
            {member ? "ตั้งรหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)" : "รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)"}
          </span>
          <PasswordInput
            required={!member}
            minLength={member ? (password.trim().length > 0 ? 6 : undefined) : 6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={member ? "เว้นว่างหากไม่เปลี่ยนรหัสผ่าน" : "อย่างน้อย 6 ตัวอักษร"}
            wrapperClassName="mt-1"
            className="text-sm"
          />
        </label>

        <label className="flex items-center gap-2.5 text-sm cursor-pointer">
          <input
            type="checkbox"
            disabled={isSelf}
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="w-4 h-4 accent-sb-pink disabled:opacity-60"
          />
          <span className="font-semibold">
            เปิดใช้งานบัญชีนี้ {isSelf ? "(ไม่สามารถระงับบัญชีตัวเองได้)" : ""}
          </span>
        </label>

        {err && <p className="text-xs text-sb-orange font-semibold">{err}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" disabled={saving} onClick={onClose} className="sb-btn-dark text-sm">
            ยกเลิก
          </button>
          <button type="submit" disabled={saving} className="sb-btn text-sm">
            {saving ? "กำลังบันทึก..." : "บันทึกข้อมูลพนักงาน"}
          </button>
        </div>
      </form>
    </AdminModalShell>
  );
}
