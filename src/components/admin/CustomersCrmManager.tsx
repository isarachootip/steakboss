"use client";

import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import type { CrmCustomerAgentInfo } from "@/services/customer-crm.service";
import { CustomerCreateModal } from "./CustomerCreateModal";
import { CustomersCrmRow } from "./CustomersCrmRow";

export interface SerializedCrmCustomer {
  key: string;
  userId: string | null;
  role: string;
  canBuyWholesale: boolean;
  referredByAgentId: string | null;
  referredByAgent: CrmCustomerAgentInfo | null;
  phone: string;
  name: string;
  email: string;
  address: string;
  postalCode: string;
  hasLine: boolean;
  orderCount: number;
  totalSpentBaht: number;
  lastActivityAt: string;
}

export interface AgentOption {
  id: string;
  agentCode: string;
  name: string;
  dcCode: string;
}

export function CustomersCrmManager({
  initialCustomers,
  agents,
}: {
  initialCustomers: SerializedCrmCustomer[];
  agents: AgentOption[];
}) {
  const [customers, setCustomers] = useState<SerializedCrmCustomer[]>(initialCustomers);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.referredByAgent?.agentCode.toLowerCase().includes(q) ?? false)
    );
  }, [customers, query]);

  async function patchCustomer(
    userId: string,
    payload: { canBuyWholesale?: boolean; referredByAgentId?: string | null },
    okMessage: string
  ) {
    setBusyId(userId);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/customers/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        customer?: Pick<
          SerializedCrmCustomer,
          "userId" | "canBuyWholesale" | "referredByAgentId" | "referredByAgent"
        >;
        error?: string;
      };
      if (!res.ok || !data.customer) {
        setNotice(data.error || "อัปเดตข้อมูลลูกค้าไม่สำเร็จ");
        return;
      }
      setCustomers((prev) => prev.map((c) => (c.userId === userId ? { ...c, ...data.customer } : c)));
      setNotice(okMessage);
    } catch {
      setNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-3xl">ลูกค้า CRM ({customers.length})</h1>
          <p className="text-sm text-sb-mute">
            จัดการสิทธิ์ราคาส่ง (-20% อนุมัติโดย DC), ผูก/เปลี่ยนตัวแทน SA และติดตามยอดซื้อสะสม
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-sb-mute absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อ, เบอร์โทร, รหัส SA..."
              className="sb-input pl-9 text-sm"
            />
          </div>
          <button type="button" onClick={() => setCreating(true)} className="sb-btn text-sm whitespace-nowrap">
            <Plus className="w-4 h-4" /> เพิ่มลูกค้าใหม่
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-sb-panel2 border border-sb-pink/40 px-4 py-2 text-xs text-sb-pink2">
          {notice}
        </div>
      )}

      <div className="sb-panel overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="text-center text-sb-mute py-10">ไม่พบข้อมูลลูกค้า</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-sb-line text-sb-mute font-display">
                <th className="text-left py-2.5">ลูกค้า</th>
                <th className="text-left py-2.5">เบอร์โทร</th>
                <th className="text-left py-2.5">ตัวแทน SA</th>
                <th className="text-left py-2.5">สิทธิ์ราคาส่ง -20%</th>
                <th className="text-right py-2.5">ออเดอร์</th>
                <th className="text-right py-2.5">ยอดซื้อสะสม</th>
                <th className="text-right py-2.5">ล่าสุด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sb-line">
              {filtered.map((c) => (
                <CustomersCrmRow
                  key={c.key}
                  customer={c}
                  agents={agents}
                  isBusy={Boolean(c.userId && busyId === c.userId)}
                  onPatch={patchCustomer}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
      {creating && (
        <CustomerCreateModal
          agents={agents}
          onClose={() => setCreating(false)}
          onCreated={(created) => {
            setCustomers((prev) => [created, ...prev]);
            setCreating(false);
            setNotice(`เพิ่มบัญชีลูกค้า "${created.name}" (${created.phone}) เรียบร้อยแล้ว`);
          }}
        />
      )}
    </div>
  );
}
