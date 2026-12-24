"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, ShieldCheck, Ban } from "lucide-react";
import { formatBaht } from "@/lib/format";
import { SALES_AGENT_STATUS_LABELS, type SalesAgentStatus } from "@/domain/sales-agent";

interface DcOption {
  id: string;
  code: string;
  name: string;
}

interface AdminAgentRow {
  id: string;
  agentCode: string;
  status: SalesAgentStatus;
  dc: DcOption;
  bankName: string;
  bankAccountNo: string;
  promptpayId: string;
  user: { id: string; name: string; phone: string | null; email: string | null; canBuyWholesale: boolean };
  _count: { referredCustomers: number; commissionEntries: number };
  quota: { deliveredVolumeBaht: number; quotaBaht: number; progressPct: number; daysLeft: number; isMet: boolean };
  commissionSummary: { pendingBaht: number; eligibleBaht: number; paidBaht: number };
}

export function AgentsManager({ dcs, isOwner }: { dcs: DcOption[]; isOwner: boolean }) {
  const [agents, setAgents] = useState<AdminAgentRow[]>([]);
  const [dcFilter, setDcFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [dcId, setDcId] = useState(dcs[0]?.id ?? "");
  const [promptpayId, setPromptpayId] = useState("");
  const [canBuyWholesale, setCanBuyWholesale] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const qs = dcFilter ? `?dcId=${encodeURIComponent(dcFilter)}` : "";
    const res = await fetch(`/api/admin/agents${qs}`);
    if (res.ok) {
      const json = (await res.json()) as { agents: AdminAgentRow[] };
      setAgents(json.agents);
    }
    setLoading(false);
  }, [dcFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function enrollAgent(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone, dcId: dcId || undefined, promptpayId, canBuyWholesale }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error || "เพิ่มตัวแทนไม่สำเร็จ");
      return;
    }
    setName("");
    setPhone("");
    setPromptpayId("");
    setCanBuyWholesale(false);
    await load();
  }

  async function patchAgent(id: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/admin/agents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">ตัวแทนขาย (Sales Agent - SA)</h1>
          <p className="text-xs text-sb-mute">จัดการรหัส SA, สิทธิ์ราคาส่ง (-20%), สังกัด DC และติดตามยอดรักษายอด 2,000 บาท/ปี</p>
        </div>
        {isOwner && dcs.length > 0 && (
          <select value={dcFilter} onChange={(e) => setDcFilter(e.target.value)} className="sb-input text-xs w-56">
            <option value="">ทุกศูนย์กระจายสินค้า (All DCs)</option>
            {dcs.map((d) => (
              <option key={d.id} value={d.id}>{d.code} · {d.name}</option>
            ))}
          </select>
        )}
      </div>

      <form onSubmit={enrollAgent} className="sb-panel grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
        <input required placeholder="ชื่อตัวแทน SA" value={name} onChange={(e) => setName(e.target.value)} className="sb-input text-sm" />
        <input required placeholder="เบอร์โทรศัพท์" value={phone} onChange={(e) => setPhone(e.target.value)} className="sb-input text-sm" />
        <input placeholder="พร้อมเพย์รับค่าคอมฯ" value={promptpayId} onChange={(e) => setPromptpayId(e.target.value)} className="sb-input text-sm" />
        <select value={dcId} onChange={(e) => setDcId(e.target.value)} className="sb-input text-sm">
          {dcs.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-xs text-sb-ink px-2 py-2">
          <input type="checkbox" checked={canBuyWholesale} onChange={(e) => setCanBuyWholesale(e.target.checked)} />
          สิทธิ์ราคาส่ง (-20%)
        </label>
        <button type="submit" className="sb-btn-pink text-xs">
          <Plus className="w-4 h-4" /> เพิ่มตัวแทน SA
        </button>
        {error && <p className="sm:col-span-2 lg:col-span-6 text-xs text-red-400">{error}</p>}
      </form>

      <div className="sb-panel overflow-x-auto">
        {loading ? (
          <p className="text-sm text-sb-mute py-6 text-center">กำลังโหลด...</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="text-sb-mute border-b border-sb-line">
              <tr>
                <th className="py-2 pr-3">รหัส / ชื่อ</th>
                <th className="py-2 pr-3">DC</th>
                <th className="py-2 pr-3">ลูกค้า</th>
                <th className="py-2 pr-3">ยอดรักษายอด (2,000/ปี)</th>
                <th className="py-2 pr-3">คอมฯ พร้อมจ่าย</th>
                <th className="py-2 pr-3">สถานะ</th>
                <th className="py-2 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sb-line">
              {agents.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 pr-3">
                    <p className="font-bold text-sb-pink2">{a.agentCode}</p>
                    <p className="text-sb-ink">{a.user.name} ({a.user.phone || "-"})</p>
                  </td>
                  <td className="py-3 pr-3">{a.dc.name}</td>
                  <td className="py-3 pr-3">{a._count.referredCustomers} คน</td>
                  <td className="py-3 pr-3">
                    <p className={a.quota.isMet ? "text-sb-ok font-bold" : "text-amber-300"}>
                      {formatBaht(a.quota.deliveredVolumeBaht)} / {formatBaht(a.quota.quotaBaht)}
                    </p>
                    <p className="text-[11px] text-sb-mute">เหลือ {a.quota.daysLeft} วัน</p>
                  </td>
                  <td className="py-3 pr-3 font-bold text-sb-ok">{formatBaht(a.commissionSummary.eligibleBaht)}</td>
                  <td className="py-3 pr-3">{SALES_AGENT_STATUS_LABELS[a.status] ?? a.status}</td>
                  <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                    <button type="button" onClick={() => patchAgent(a.id, { canBuyWholesale: !a.user.canBuyWholesale })} className="sb-btn-dark text-[11px] px-2 py-1">
                      {a.user.canBuyWholesale ? "ส่ง -20%: เปิด" : "ส่ง -20%: ปิด"}
                    </button>
                    {a.status !== "ACTIVE" ? (
                      <button type="button" onClick={() => patchAgent(a.id, { status: "ACTIVE", renewCycle: true })} className="sb-btn-pink text-[11px] px-2 py-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> อนุมัติ/ต่ออายุ
                      </button>
                    ) : (
                      <button type="button" onClick={() => patchAgent(a.id, { status: "SUSPENDED" })} className="sb-btn-dark text-[11px] px-2 py-1 text-red-300">
                        <Ban className="w-3.5 h-3.5" /> ระงับ
                      </button>
                    )}
                    <button type="button" onClick={() => patchAgent(a.id, { renewCycle: true })} className="sb-btn-dark text-[11px] px-2 py-1" title="รีเซ็ตรอบปีใหม่">
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
