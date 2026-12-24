"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Factory, LogOut, Save } from "lucide-react";
import { formatBaht } from "@/lib/format";
import {
  FACTORY_PO_STATUSES,
  FACTORY_PO_STATUS_LABELS,
  type FactoryPoStatus,
} from "@/schemas/dc-factory.schema";

interface FactoryPoRow {
  id: string;
  poNo: string;
  status: string;
  factoryStatus: FactoryPoStatus;
  expectedDate: string;
  factoryPromisedDate: string | null;
  supplierShippingBaht: number;
  supplierReceiptNo: string;
  totalCostBaht: number;
  note: string;
  dc: { id: string; code: string; name: string; phone: string } | null;
  items: Array<{
    id: string;
    skuSnapshot: string;
    productNameSnapshot: string;
    unitLabel: string;
    orderedQty: number;
    receivedQty: number;
    unitCostBaht: number;
    lineTotalBaht: number;
  }>;
}

export function FactoryPortalWorkspace({
  factoryName,
  userName,
}: {
  factoryName: string;
  userName: string;
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<FactoryPoRow[]>([]);
  const [drafts, setDrafts] = useState<
    Record<string, { factoryStatus: FactoryPoStatus; promisedDate: string; receiptNo: string; shipping: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/factory/orders");
    if (res.ok) {
      const json = (await res.json()) as { orders: FactoryPoRow[] };
      setOrders(json.orders);
      const nextDrafts: typeof drafts = {};
      for (const po of json.orders) {
        nextDrafts[po.id] = {
          factoryStatus: po.factoryStatus,
          promisedDate: po.factoryPromisedDate ? po.factoryPromisedDate.slice(0, 10) : po.expectedDate.slice(0, 10),
          receiptNo: po.supplierReceiptNo || "",
          shipping: String(po.supplierShippingBaht || 0),
        };
      }
      setDrafts(nextDrafts);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function savePo(po: FactoryPoRow) {
    const d = drafts[po.id];
    if (!d) return;
    setSavingId(po.id);
    setError("");
    setMsg("");
    try {
      const res = await fetch(`/api/factory/orders/${po.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          factoryStatus: d.factoryStatus,
          factoryPromisedDate: d.promisedDate ? new Date(`${d.promisedDate}T00:00:00.000Z`).toISOString() : null,
          supplierReceiptNo: d.receiptNo,
          supplierShippingBaht: Math.max(0, Number(d.shipping) || 0),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "อัปเดตไม่สำเร็จ");
      setMsg(`อัปเดตใบสั่งผลิต ${po.poNo} เรียบร้อยแล้ว`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setSavingId(null);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin-login");
    router.refresh();
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <header className="sb-panel flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl flex items-center gap-2">
            <Factory className="w-6 h-6 text-sb-pink" />
            Factory Portal · {factoryName}
          </h1>
          <p className="text-xs text-sb-mute">ผู้ใช้งาน: {userName} · คิวผลิตและใบสั่งซื้อ (PO) จาก SteakBoss DC</p>
        </div>
        <button type="button" onClick={logout} className="sb-btn-dark text-xs">
          <LogOut className="w-4 h-4" /> ออกจากระบบ
        </button>
      </header>

      {msg && <div className="rounded-xl border border-sb-ok/40 bg-sb-ok/10 px-4 py-2 text-xs text-sb-ok">{msg}</div>}
      {error && <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs text-red-300">{error}</div>}

      {orders.length === 0 ? (
        <div className="sb-panel text-center py-12 text-sb-mute text-sm">ยังไม่มีใบสั่งซื้อ (PO) ค้างส่งสำหรับโรงงานนี้</div>
      ) : (
        <div className="space-y-4">
          {orders.map((po) => {
            const d = drafts[po.id] ?? { factoryStatus: po.factoryStatus, promisedDate: "", receiptNo: "", shipping: "0" };
            return (
              <div key={po.id} className="sb-panel space-y-4">
                <div className="flex flex-wrap justify-between gap-2 border-b border-sb-line pb-3">
                  <div>
                    <p className="font-display font-bold text-lg text-sb-pink2">{po.poNo}</p>
                    <p className="text-xs text-sb-mute">
                      สั่งโดย: {po.dc ? `${po.dc.name} (${po.dc.code})` : "SteakBoss DC"} · ต้องการรับ: {new Date(po.expectedDate).toLocaleDateString("th-TH")}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-bold text-base">{formatBaht(po.totalCostBaht)}</p>
                    <p className="text-sb-mute">สถานะ PO: {po.status}</p>
                  </div>
                </div>

                <div className="divide-y divide-sb-line text-xs">
                  {po.items.map((item) => (
                    <div key={item.id} className="py-1.5 flex justify-between">
                      <span>{item.skuSnapshot} · {item.productNameSnapshot}</span>
                      <span className="font-semibold">{item.orderedQty} {item.unitLabel} (รับแล้ว {item.receivedQty})</span>
                    </div>
                  ))}
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5 items-end pt-2 border-t border-sb-line">
                  <label className="text-xs space-y-1">
                    <span className="text-sb-mute">สถานะผลิต/จัดส่ง</span>
                    <select
                      value={d.factoryStatus}
                      onChange={(e) => setDrafts((p) => ({ ...p, [po.id]: { ...d, factoryStatus: e.target.value as FactoryPoStatus } }))}
                      className="sb-input text-xs"
                    >
                      {FACTORY_PO_STATUSES.map((st) => (
                        <option key={st} value={st}>{FACTORY_PO_STATUS_LABELS[st]}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="text-sb-mute">วันจัดส่งโดยประมาณ</span>
                    <input type="date" value={d.promisedDate} onChange={(e) => setDrafts((p) => ({ ...p, [po.id]: { ...d, promisedDate: e.target.value } }))} className="sb-input text-xs" />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="text-sb-mute">เลขใบส่งของ (DO/Invoice)</span>
                    <input value={d.receiptNo} onChange={(e) => setDrafts((p) => ({ ...p, [po.id]: { ...d, receiptNo: e.target.value } }))} className="sb-input text-xs" />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="text-sb-mute">ค่าขนส่งโรงงาน (บาท)</span>
                    <input type="number" min={0} value={d.shipping} onChange={(e) => setDrafts((p) => ({ ...p, [po.id]: { ...d, shipping: e.target.value } }))} className="sb-input text-xs" />
                  </label>
                  <button type="button" disabled={savingId === po.id} onClick={() => savePo(po)} className="sb-btn-pink text-xs">
                    <Save className="w-4 h-4" /> {savingId === po.id ? "กำลังบันทึก..." : "บันทึกสถานะ"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
