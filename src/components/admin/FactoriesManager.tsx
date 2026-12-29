"use client";

import { useCallback, useEffect, useState } from "react";
import { Factory, Plus, UserPlus } from "lucide-react";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { FactoryStaffRow, type FactoryStaffItem } from "./FactoryStaffRow";

interface FactoryRow {
  id: string;
  code: string;
  name: string;
  contactName: string;
  phone: string;
  address: string;
  isActive: boolean;
  isDefault: boolean;
  staff: FactoryStaffItem[];
  _count: { purchaseOrders: number };
}

export function FactoriesManager() {
  const [factories, setFactories] = useState<FactoryRow[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [staffFactoryId, setStaffFactoryId] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/factories");
    if (res.ok) {
      const json = (await res.json()) as { factories: FactoryRow[] };
      setFactories(json.factories);
      if (!staffFactoryId && json.factories[0]) setStaffFactoryId(json.factories[0].id);
    }
  }, [staffFactoryId]);

  useEffect(() => {
    load();
  }, [load]);

  async function addFactory(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/admin/factories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name, contactName, phone }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error || "เพิ่มโรงงานไม่สำเร็จ");
      return;
    }
    setCode("");
    setName("");
    setContactName("");
    setPhone("");
    setMsg("เพิ่มโรงงานเรียบร้อยแล้ว");
    await load();
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/admin/factories/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        factoryId: staffFactoryId,
        name: staffName,
        email: staffEmail,
        password: staffPassword,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error || "สร้างบัญชีโรงงานไม่สำเร็จ");
      return;
    }
    setStaffName("");
    setStaffEmail("");
    setStaffPassword("");
    setMsg("สร้างบัญชี Login สำหรับ Factory Portal เรียบร้อยแล้ว");
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl">จัดการโรงงาน (Multi-Factory)</h1>
        <p className="text-xs text-sb-mute">เพิ่มโรงงานและสร้างบัญชี Login (Role FACTORY) เพื่อเข้า Factory Portal ดูคิวผลิต/ใบ PO และแจ้งวันส่ง</p>
      </div>

      {msg && <div className="rounded-xl border border-sb-ok/40 bg-sb-ok/10 px-4 py-2 text-xs text-sb-ok">{msg}</div>}
      {error && <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs text-red-300">{error}</div>}

      <form onSubmit={addFactory} className="sb-panel grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
        <input required placeholder="รหัสโรงงาน (เช่น FAC-AT)" value={code} onChange={(e) => setCode(e.target.value)} className="sb-input text-sm" />
        <input required placeholder="ชื่อโรงงาน" value={name} onChange={(e) => setName(e.target.value)} className="sb-input text-sm" />
        <input placeholder="ชื่อผู้ติดต่อ" value={contactName} onChange={(e) => setContactName(e.target.value)} className="sb-input text-sm" />
        <input placeholder="เบอร์โทร" value={phone} onChange={(e) => setPhone(e.target.value)} className="sb-input text-sm" />
        <button type="submit" className="sb-btn-pink text-xs"><Plus className="w-4 h-4" /> เพิ่มโรงงาน</button>
      </form>

      <form onSubmit={addStaff} className="sb-panel grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
        <select value={staffFactoryId} onChange={(e) => setStaffFactoryId(e.target.value)} className="sb-input text-sm">
          {factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <input required placeholder="ชื่อพนักงานโรงงาน" value={staffName} onChange={(e) => setStaffName(e.target.value)} className="sb-input text-sm" />
        <input required type="email" placeholder="อีเมลเข้าสู่ระบบ" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className="sb-input text-sm" />
        <PasswordInput
          required
          minLength={6}
          autoComplete="new-password"
          placeholder="รหัสผ่าน (6+ ตัว)"
          value={staffPassword}
          onChange={(e) => setStaffPassword(e.target.value)}
          wrapperClassName="w-full"
          className="text-sm"
        />
        <button type="submit" className="sb-btn-dark text-xs"><UserPlus className="w-4 h-4" /> สร้างบัญชี Factory</button>
      </form>

      <div className="grid gap-4 md:grid-cols-2">
        {factories.map((f) => (
          <div key={f.id} className="sb-panel space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display font-bold text-lg flex items-center gap-2">
                  <Factory className="w-4 h-4 text-sb-pink" /> {f.name}
                  <span className="text-xs font-mono text-sb-mute">({f.code})</span>
                </p>
                <p className="text-xs text-sb-mute">ผู้ติดต่อ: {f.contactName || "-"} · โทร {f.phone || "-"} · ใบ PO {f._count.purchaseOrders} ใบ</p>
              </div>
              {f.isDefault && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sb-pink/20 text-sb-pink2">โรงงานหลัก</span>}
            </div>
            <div className="border-t border-sb-line pt-2 space-y-2 text-xs">
              <p className="text-sb-mute font-semibold">บัญชีเข้าใช้ Factory Portal ({f.staff.length}):</p>
              {f.staff.length === 0 ? (
                <p className="text-sb-mute">ยังไม่มีบัญชี Login</p>
              ) : (
                f.staff.map((s) => (
                  <FactoryStaffRow
                    key={s.id}
                    staff={s}
                    onUpdated={async (okMsg) => {
                      setError("");
                      setMsg(okMsg);
                      await load();
                    }}
                  />
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
