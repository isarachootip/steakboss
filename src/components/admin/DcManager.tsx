"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Plus } from "lucide-react";

interface DcRow {
  id: string;
  code: string;
  name: string;
  phone: string;
  address: string;
  isActive: boolean;
  isDefault: boolean;
  _count: { staff: number; salesAgents: number; orders: number; paymentAccounts: number };
}

export function DcManager() {
  const [dcs, setDcs] = useState<DcRow[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/dcs");
    if (res.ok) {
      const json = (await res.json()) as { dcs: DcRow[] };
      setDcs(json.dcs);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createDc(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/dcs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name, phone, address }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error || "เพิ่มศูนย์กระจายสินค้าไม่สำเร็จ");
      return;
    }
    setCode("");
    setName("");
    setPhone("");
    setAddress("");
    await load();
  }

  async function toggleActive(dc: DcRow) {
    await fetch(`/api/admin/dcs/${dc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !dc.isActive }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl">ศูนย์กระจายสินค้า (Multi-DC)</h1>
        <p className="text-xs text-sb-mute">แยกคลังสต็อก, พนักงาน, บัญชี PromptPay, ตัวแทน SA และรอบจ่ายค่าคอมฯ ต่อศูนย์กระจายสินค้า</p>
      </div>

      <form onSubmit={createDc} className="sb-panel grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
        <input required placeholder="รหัส DC (เช่น DC-NORTH)" value={code} onChange={(e) => setCode(e.target.value)} className="sb-input text-sm" />
        <input required placeholder="ชื่อศูนย์กระจายสินค้า" value={name} onChange={(e) => setName(e.target.value)} className="sb-input text-sm" />
        <input placeholder="เบอร์โทร DC" value={phone} onChange={(e) => setPhone(e.target.value)} className="sb-input text-sm" />
        <input placeholder="ที่อยู่/เขตพื้นที่" value={address} onChange={(e) => setAddress(e.target.value)} className="sb-input text-sm" />
        <button type="submit" className="sb-btn-pink text-xs">
          <Plus className="w-4 h-4" /> เพิ่มศูนย์ DC ใหม่
        </button>
        {error && <p className="sm:col-span-2 lg:col-span-5 text-xs text-red-400">{error}</p>}
      </form>

      <div className="grid gap-4 md:grid-cols-2">
        {dcs.map((dc) => (
          <div key={dc.id} className="sb-panel space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display font-bold text-lg flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sb-pink" />
                  {dc.name}
                  <span className="text-xs font-mono text-sb-mute">({dc.code})</span>
                </p>
                <p className="text-xs text-sb-mute">{dc.address || "-"} · โทร {dc.phone || "-"}</p>
              </div>
              <div className="flex items-center gap-1.5">
                {dc.isDefault && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sb-pink/20 text-sb-pink2">DC หลัก</span>}
                <button type="button" onClick={() => toggleActive(dc)} className="sb-btn-dark text-[11px] px-2.5 py-1">
                  {dc.isActive ? "เปิดใช้งาน" : "ปิดใช้งาน"}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center text-xs pt-2 border-t border-sb-line">
              <div><p className="text-sb-mute">SA</p><p className="font-bold">{dc._count.salesAgents}</p></div>
              <div><p className="text-sb-mute">พนักงาน</p><p className="font-bold">{dc._count.staff}</p></div>
              <div><p className="text-sb-mute">บัญชีรับเงิน</p><p className="font-bold">{dc._count.paymentAccounts}</p></div>
              <div><p className="text-sb-mute">ออเดอร์</p><p className="font-bold">{dc._count.orders}</p></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
