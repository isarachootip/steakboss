"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, RefreshCw } from "lucide-react";
import { formatBaht } from "@/lib/format";

interface DcOption {
  id: string;
  code: string;
  name: string;
}

interface PayoutRow {
  id: string;
  payoutNo: string;
  periodLabel: string;
  entryCount: number;
  totalAmountBaht: number;
  status: string;
  slipUrl: string | null;
  transferRef: string;
  paidAt: string | null;
  dc: DcOption;
  agent: {
    agentCode: string;
    promptpayId: string;
    bankName: string;
    bankAccountNo: string;
    user: { name: string; phone: string | null };
  };
}

export function CommissionsManager({ dcs, isOwner }: { dcs: DcOption[]; isOwner: boolean }) {
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [dcId, setDcId] = useState(dcs[0]?.id ?? "");
  const [periodLabel, setPeriodLabel] = useState("");
  const [slipDrafts, setSlipDrafts] = useState<Record<string, { slipUrl: string; transferRef: string }>>({});
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const qs = isOwner && dcId ? `?dcId=${encodeURIComponent(dcId)}` : "";
    const res = await fetch(`/api/admin/commissions/payouts${qs}`);
    if (res.ok) {
      const json = (await res.json()) as { payouts: PayoutRow[] };
      setPayouts(json.payouts);
    }
  }, [dcId, isOwner]);

  useEffect(() => {
    load();
  }, [load]);

  async function createBatch(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/admin/commissions/payouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dcId: dcId || undefined, periodLabel }),
    });
    const json = (await res.json()) as { error?: string; payouts?: PayoutRow[] };
    if (!res.ok) {
      setError(json.error || "สร้างรอบจ่ายไม่สำเร็จ");
      return;
    }
    setMsg(`สร้างรอบจ่ายสำเร็จ ${json.payouts?.length ?? 0} รายการ`);
    setPeriodLabel("");
    await load();
  }

  async function confirmPaid(id: string) {
    setError("");
    setMsg("");
    const draft = slipDrafts[id] ?? { slipUrl: "", transferRef: "" };
    const res = await fetch(`/api/admin/commissions/payouts/${id}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error || "ยืนยันการโอนไม่สำเร็จ");
      return;
    }
    setMsg("ยืนยันการโอนค่าคอมมิชชันและลงบัญชีรายจ่าย (Expense) เรียบร้อยแล้ว");
    await load();
  }

  async function runCycleCheck() {
    setError("");
    const res = await fetch("/api/cron/sa-cycles", { method: "POST" });
    const json = (await res.json()) as { checkedCount?: number; renewedCount?: number; expiredCount?: number; error?: string };
    if (!res.ok) {
      setError(json.error || "ตรวจรอบสมาชิก SA ไม่สำเร็จ");
      return;
    }
    setMsg(`ตรวจ SA ${json.checkedCount ?? 0} ราย: ต่ออายุ ${json.renewedCount ?? 0}, หมดอายุ ${json.expiredCount ?? 0}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">ค่าคอมมิชชัน SA & ตัดรอบโอน (Payouts)</h1>
          <p className="text-xs text-sb-mute">รวมยอดออเดอร์ที่จัดส่งสำเร็จ (DELIVERED) แยกตาม DC พร้อมแนบสลิปและลง Expense อัตโนมัติ</p>
        </div>
        <button type="button" onClick={runCycleCheck} className="sb-btn-dark text-xs">
          <RefreshCw className="w-3.5 h-3.5" /> ตรวจรอบรักษายอด 2,000/ปี ตอนนี้
        </button>
      </div>

      <form onSubmit={createBatch} className="sb-panel flex flex-wrap gap-3 items-end">
        {dcs.length > 0 && (
          <select value={dcId} onChange={(e) => setDcId(e.target.value)} className="sb-input text-sm w-56">
            {dcs.map((d) => (
              <option key={d.id} value={d.id}>{d.code} · {d.name}</option>
            ))}
          </select>
        )}
        <input
          required
          placeholder="ชื่อรอบจ่าย เช่น รอบ 1-15 ธ.ค. 69"
          value={periodLabel}
          onChange={(e) => setPeriodLabel(e.target.value)}
          className="sb-input text-sm flex-1 min-w-[220px]"
        />
        <button type="submit" className="sb-btn-pink text-xs">
          <Plus className="w-4 h-4" /> สร้างรอบจ่ายจากยอดพร้อมจ่าย
        </button>
      </form>

      {msg && <div className="rounded-xl border border-sb-ok/40 bg-sb-ok/10 px-4 py-2 text-xs text-sb-ok">{msg}</div>}
      {error && <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs text-red-300">{error}</div>}

      <div className="space-y-3">
        {payouts.map((p) => {
          const draft = slipDrafts[p.id] ?? { slipUrl: "", transferRef: "" };
          return (
            <div key={p.id} className="sb-panel space-y-3">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-bold text-sm">{p.payoutNo} · {p.periodLabel}</p>
                  <p className="text-xs text-sb-mute">
                    {p.agent.agentCode} {p.agent.user.name} · {p.dc.name} · พร้อมเพย์: {p.agent.promptpayId || p.agent.bankAccountNo || "-"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display font-bold text-xl text-sb-pink2">{formatBaht(p.totalAmountBaht)}</p>
                  <p className="text-xs text-sb-mute">{p.entryCount} ออเดอร์ · สถานะ: {p.status}</p>
                </div>
              </div>

              {p.status === "DRAFT" ? (
                <div className="grid gap-2 sm:grid-cols-[1fr_180px_auto]">
                  <input
                    placeholder="ลิงก์/URL รูปสลิปการโอน"
                    value={draft.slipUrl}
                    onChange={(e) =>
                      setSlipDrafts((prev) => ({ ...prev, [p.id]: { ...draft, slipUrl: e.target.value } }))
                    }
                    className="sb-input text-xs"
                  />
                  <input
                    placeholder="เลขอ้างอิงโอน (Ref)"
                    value={draft.transferRef}
                    onChange={(e) =>
                      setSlipDrafts((prev) => ({ ...prev, [p.id]: { ...draft, transferRef: e.target.value } }))
                    }
                    className="sb-input text-xs"
                  />
                  <button type="button" onClick={() => confirmPaid(p.id)} className="sb-btn-pink text-xs">
                    <CheckCircle2 className="w-4 h-4" /> ยืนยันโอนแล้ว
                  </button>
                </div>
              ) : (
                <div className="text-xs text-sb-ok flex items-center justify-between">
                  <span>โอนแล้วเมื่อ {p.paidAt ? new Date(p.paidAt).toLocaleString("th-TH") : "-"} {p.transferRef ? `· Ref: ${p.transferRef}` : ""}</span>
                  {p.slipUrl && (
                    <a href={p.slipUrl} target="_blank" rel="noreferrer" className="underline text-sb-pink2">
                      ดูสลิปการโอน
                    </a>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
