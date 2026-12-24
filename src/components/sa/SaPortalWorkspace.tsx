"use client";

import { useCallback, useEffect, useState } from "react";
import { Users, Wallet, ShoppingBag, LayoutDashboard } from "lucide-react";
import { formatBaht } from "@/lib/format";
import { COMMISSION_STATUS_LABELS, type CommissionEntryStatus } from "@/domain/sales-agent";
import { SaQuotaCard } from "./SaQuotaCard";
import { SaAssistedOrderForm } from "./SaAssistedOrderForm";
import type { SaCustomerRowDto, SaDashboardDto, SaProductOption } from "./sa-portal-types";

type TabKey = "overview" | "order" | "customers" | "commissions";

export function SaPortalWorkspace({ products }: { products: SaProductOption[] }) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [data, setData] = useState<SaDashboardDto | null>(null);
  const [customers, setCustomers] = useState<SaCustomerRowDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [meRes, custRes] = await Promise.all([
        fetch("/api/sa/me"),
        fetch("/api/sa/customers"),
      ]);
      if (!meRes.ok) {
        const j = (await meRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || "บัญชีของคุณยังไม่ได้รับสิทธิ์ตัวแทนขาย (SA)");
      }
      setData((await meRes.json()) as SaDashboardDto);
      if (custRes.ok) {
        const cj = (await custRes.json()) as { customers: SaCustomerRowDto[] };
        setCustomers(cj.customers);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 py-16 text-center text-sb-mute">กำลังโหลดข้อมูลตัวแทนขาย (SA)...</div>;
  }
  if (error || !data) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center sb-panel space-y-2">
        <h1 className="font-display font-bold text-xl">พอร์ทัลตัวแทนขาย SteakBoss SA</h1>
        <p className="text-sm text-amber-300">{error}</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">
            ตัวแทนขาย <span className="text-sb-pink">{data.agent.agentCode}</span>
          </h1>
          <p className="text-xs text-sb-mute">
            {data.agent.user.name} · สังกัด {data.agent.dc.name} ({data.agent.dc.code})
          </p>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {([
            ["overview", "ภาพรวม", LayoutDashboard],
            ["order", "คีย์ออเดอร์ (6%)", ShoppingBag],
            ["customers", `ลูกค้า (${data.customerCount})`, Users],
            ["commissions", "ค่าคอมฯ & สลิป", Wallet],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                tab === key ? "bg-sb-pink text-[#1a1205]" : "bg-sb-panel2 text-sb-ink/80"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="sb-panel p-4">
          <p className="text-xs text-sb-mute">รอจัดส่งสำเร็จ</p>
          <p className="font-display font-bold text-xl text-amber-300">{formatBaht(data.summary.pendingBaht)}</p>
        </div>
        <div className="sb-panel p-4">
          <p className="text-xs text-sb-mute">พร้อมตัดรอบจ่าย</p>
          <p className="font-display font-bold text-xl text-sb-pink2">{formatBaht(data.summary.eligibleBaht)}</p>
        </div>
        <div className="sb-panel p-4">
          <p className="text-xs text-sb-mute">โอนรับแล้วทั้งหมด</p>
          <p className="font-display font-bold text-xl text-sb-ok">{formatBaht(data.summary.paidBaht)}</p>
        </div>
      </div>

      {tab === "overview" && <SaQuotaCard data={data} />}
      {tab === "order" && <SaAssistedOrderForm products={products} onCreated={loadAll} />}

      {tab === "customers" && (
        <div className="sb-panel space-y-3">
          <h2 className="font-display font-bold text-lg">ลูกค้าในสังกัด ({customers.length})</h2>
          {customers.length === 0 ? (
            <p className="text-xs text-sb-mute">ยังไม่มีลูกค้าในสังกัด แชร์ลิงก์แนะนำในหน้าภาพรวมได้เลยครับ</p>
          ) : (
            <div className="divide-y divide-sb-line text-sm">
              {customers.map((c) => (
                <div key={c.id} className="py-2.5 flex justify-between items-center gap-2">
                  <div>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-xs text-sb-mute">{c.phone || "LINE Member"} · {c.orderCount} ออเดอร์</p>
                  </div>
                  <span className="font-bold text-sb-ok">{formatBaht(c.deliveredSpentBaht)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "commissions" && (
        <div className="space-y-4">
          <div className="sb-panel space-y-3">
            <h2 className="font-display font-bold text-lg">รายการค่าคอมมิชชันล่าสุด</h2>
            <div className="divide-y divide-sb-line text-xs">
              {data.recentEntries.map((e) => (
                <div key={e.id} className="py-2.5 flex justify-between items-center gap-2">
                  <div>
                    <p className="font-semibold text-sm">{e.orderNo} · {e.customerName}</p>
                    <p className="text-sb-mute">
                      {e.sourceType === "SA_PLACED" ? "SA ส่งออเดอร์ (6%)" : "ลูกค้าสั่งเอง (3%)"} · ฐาน {formatBaht(e.baseAmountBaht)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-sb-pink2">{formatBaht(e.commissionBaht)}</p>
                    <p className="text-sb-mute">{COMMISSION_STATUS_LABELS[e.status as CommissionEntryStatus] ?? e.status}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="sb-panel space-y-3">
            <h2 className="font-display font-bold text-lg">ประวัติรอบโอนเงิน (Payouts)</h2>
            {data.payouts.length === 0 ? (
              <p className="text-xs text-sb-mute">ยังไม่มีประวัติรอบโอนเงิน</p>
            ) : (
              <div className="divide-y divide-sb-line text-xs">
                {data.payouts.map((p) => (
                  <div key={p.id} className="py-2.5 flex justify-between items-center gap-2">
                    <div>
                      <p className="font-semibold text-sm">{p.payoutNo} · {p.periodLabel}</p>
                      <p className="text-sb-mute">{p.entryCount} รายการ · สถานะ {p.status}</p>
                    </div>
                    <div className="text-right space-y-1">
                      <p className="font-bold text-sb-ok">{formatBaht(p.totalAmountBaht)}</p>
                      {p.slipUrl && (
                        <a href={p.slipUrl} target="_blank" rel="noreferrer" className="text-sb-pink2 underline block">
                          ดูสลิปโอน
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
