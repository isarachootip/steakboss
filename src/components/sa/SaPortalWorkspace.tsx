"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Users, Wallet, ShoppingBag, LayoutDashboard, AlertTriangle } from "lucide-react";
import { formatBaht } from "@/lib/format";
import {
  SALES_AGENT_STATUS_LABELS,
  type SalesAgentStatus,
} from "@/domain/sales-agent";
import { canPlaceSaAssistedOrder } from "@/domain/user-roles";
import { SaQuotaCard } from "./SaQuotaCard";
import { SaAssistedOrderForm } from "./SaAssistedOrderForm";
import { SaCommissionsPanel } from "./SaCommissionsPanel";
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

  const canOrder = canPlaceSaAssistedOrder(data.agent.status);
  const statusLabel =
    SALES_AGENT_STATUS_LABELS[data.agent.status as SalesAgentStatus] ?? data.agent.status;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      {!canOrder && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
            <span>
              สถานะตัวแทนขายของคุณคือ <strong>{statusLabel}</strong> — ชั่วคราวยังไม่สามารถคีย์ออเดอร์รับค่าคอมฯ ได้ แต่ยังสามารถสั่งซื้อในฐานะลูกค้าได้ตามปกติ
            </span>
          </div>
          <Link href="/account" className="sb-btn-dark text-xs px-3 py-1.5">
            ไปหน้าบัญชีลูกค้า
          </Link>
        </div>
      )}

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
      {tab === "order" &&
        (canOrder ? (
          <SaAssistedOrderForm products={products} onCreated={loadAll} />
        ) : (
          <div className="sb-panel text-center text-sm text-amber-300 py-8">
            ไม่สามารถคีย์ออเดอร์แทนลูกค้าได้ในสถานะ &ldquo;{statusLabel}&rdquo; กรุณาติดต่อผู้ดูแล DC เพื่ออนุมัติหรือต่ออายุ
          </div>
        ))}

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

      {tab === "commissions" && <SaCommissionsPanel data={data} />}
    </div>
  );
}
