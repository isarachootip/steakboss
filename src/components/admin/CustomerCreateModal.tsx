"use client";

import { useState } from "react";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { AdminModalShell } from "./AdminModalShell";
import type { AgentOption, SerializedCrmCustomer } from "./CustomersCrmManager";

export function CustomerCreateModal({
  agents,
  onClose,
  onCreated,
}: {
  agents: AgentOption[];
  onClose: () => void;
  onCreated: (customer: SerializedCrmCustomer) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [referredByAgentId, setReferredByAgentId] = useState("");
  const [canBuyWholesale, setCanBuyWholesale] = useState(false);
  const [addressLine, setAddressLine] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          email: email.trim() || undefined,
          password: password || undefined,
          referredByAgentId: referredByAgentId || null,
          canBuyWholesale,
          addressLine,
          postalCode,
        }),
      });
      const data = (await res.json()) as {
        customer?: SerializedCrmCustomer;
        error?: string;
      };
      if (!res.ok || !data.customer) {
        setErr(data.error || "เพิ่มบัญชีลูกค้าไม่สำเร็จ");
        return;
      }
      onCreated(data.customer);
    } catch {
      setErr("การเชื่อมต่อขัดข้อง กรุณาลองใหม่อีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminModalShell
      title="เพิ่มลูกค้าใหม่ (Customer)"
      onClose={onClose}
      disableClose={saving}
      panelClassName="max-w-lg space-y-4"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-xs font-semibold text-sb-mute">ชื่อ-นามสกุล *</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น คุณสมหญิง ใจดี"
              className="sb-input mt-1 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="text-xs font-semibold text-sb-mute">เบอร์โทรศัพท์ *</span>
            <input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0891234567"
              className="sb-input mt-1 text-sm"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-xs font-semibold text-sb-mute">อีเมล (ไม่บังคับ)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="customer@example.com"
              className="sb-input mt-1 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="text-xs font-semibold text-sb-mute">รหัสผ่านล็อกอินเว็บ (ไม่บังคับ)</span>
            <PasswordInput
              minLength={password.length > 0 ? 6 : undefined}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="อย่างน้อย 6 ตัวอักษร"
              wrapperClassName="mt-1"
              className="text-sm"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-xs font-semibold text-sb-mute">ผูกตัวแทนขาย SA (ไม่บังคับ)</span>
            <select
              value={referredByAgentId}
              onChange={(e) => setReferredByAgentId(e.target.value)}
              className="sb-input mt-1 text-sm"
            >
              <option value="">— ลูกค้าตรง (ไม่ผูก SA) —</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.agentCode} · {a.name} ({a.dcCode})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-xs font-semibold text-sb-mute">รหัสไปรษณีย์ (ไม่บังคับ)</span>
            <input
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="10220"
              className="sb-input mt-1 text-sm"
            />
          </label>
        </div>

        <label className="block text-sm">
          <span className="text-xs font-semibold text-sb-mute">ที่อยู่จัดส่งหลัก (ไม่บังคับ)</span>
          <input
            value={addressLine}
            onChange={(e) => setAddressLine(e.target.value)}
            placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด"
            className="sb-input mt-1 text-sm"
          />
        </label>

        <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={canBuyWholesale}
            onChange={(e) => setCanBuyWholesale(e.target.checked)}
            className="w-4 h-4 accent-sb-pink"
          />
          <span className="font-semibold">อนุมัติสิทธิ์ราคาส่ง (-20%) ทันที</span>
        </label>

        {err && <p className="text-xs text-sb-orange font-semibold">{err}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" disabled={saving} onClick={onClose} className="sb-btn-dark text-sm">
            ยกเลิก
          </button>
          <button type="submit" disabled={saving} className="sb-btn text-sm">
            {saving ? "กำลังบันทึก..." : "บันทึกข้อมูลลูกค้า"}
          </button>
        </div>
      </form>
    </AdminModalShell>
  );
}
