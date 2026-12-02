"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { PoUnitOption } from "@/domain/quick-po";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import type { PoProductOption } from "./po-ui-helpers";
import {
  adjustCatalogDraftQty,
  buildKeyedProductMap,
  buildQuickPoPayload,
  computeDraftSummaryAndTotals,
  createCustomDraftRow,
  createInitialQuickPoForm,
  switchCatalogDraftUnit,
  upsertCatalogDraftRow,
  type QuickOrderDraftRow,
  type QuickPoCustomerForm,
} from "./quick-po-draft-types";
import { QuickPoKeyPanel } from "./QuickPoKeyPanel";
import { QuickPoOrderSummaryPanel } from "./QuickPoOrderSummaryPanel";
import {
  QuickPoStickyFooterBar,
  QuickPoTabBar,
  type QuickPoTab,
} from "./QuickPoTabChrome";

export function QuickPoWorkspace({
  productOptions,
}: {
  productOptions: PoProductOption[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<QuickPoTab>("product");
  const [rows, setRows] = useState<QuickOrderDraftRow[]>([]);
  const [form, setForm] = useState<QuickPoCustomerForm>(createInitialQuickPoForm);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (rows.length === 0 || saving) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [rows.length, saving]);

  const keyedByProductId = useMemo(() => buildKeyedProductMap(rows), [rows]);
  const { summary: unitSummary, totals: draftTotals } = useMemo(
    () => computeDraftSummaryAndTotals(rows, form.customerType),
    [rows, form.customerType]
  );

  function handleAddCatalogProduct(prod: PoProductOption, unit: PoUnitOption) {
    setErr(null);
    setRows((prev) => upsertCatalogDraftRow(prev, prod, unit));
  }

  function handleAdjustCatalogQty(productId: string, delta: number) {
    setErr(null);
    setRows((prev) => adjustCatalogDraftQty(prev, productId, delta));
  }

  function handleSwitchCatalogUnit(productId: string, unit: PoUnitOption) {
    setErr(null);
    setRows((prev) => switchCatalogDraftUnit(prev, productId, unit));
  }

  function handleAddCustomItem(
    name: string,
    qty: number,
    unit: PoUnitOption,
    unitCostBaht: number
  ) {
    setErr(null);
    setRows((prev) => [...prev, createCustomDraftRow(name, qty, unit, unitCostBaht)]);
  }

  function handleUpdateRow(key: string, patch: Partial<QuickOrderDraftRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function handleRemoveRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (rows.length === 0) {
      setErr("กรุณาเพิ่มรายการสินค้าอย่างน้อย 1 รายการ");
      return;
    }
    setSaving(true);
    const res = await fetch("/api/admin/purchase-orders/quick", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildQuickPoPayload(form, rows)),
    });
    const data = (await res.json()) as {
      purchaseOrder?: PurchaseOrderDetailDto;
      error?: string;
    };
    if (!res.ok || !data.purchaseOrder) {
      setSaving(false);
      setErr(data.error || "สร้าง Quick PO ไม่สำเร็จ");
      return;
    }
    router.push(`/admin/purchase-orders/${data.purchaseOrder.id}`);
  }

  return (
    <div className={`space-y-4 ${activeTab === "product" && rows.length > 0 ? "pb-24" : "pb-6"}`}>
      <div>
        <Link
          href="/admin/purchase-orders"
          className="inline-flex items-center gap-1.5 text-xs text-sb-mute hover:text-sb-ink mb-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> กลับไปรายการใบสั่งซื้อ (PO)
        </Link>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl">
          เปิด Quick PO ส่งโรงงาน SteakBoss
        </h1>
        <p className="text-xs sm:text-sm text-sb-mute">
          Tab Product: เลือกหมวด ค้นหา กดเพิ่ม ➔ Tab Ordering: ตรวจราคาอ้างอิง ยอดรวม และส่งโรงงาน
        </p>
      </div>

      <QuickPoTabBar
        activeTab={activeTab}
        lineCount={rows.length}
        grandTotalBaht={draftTotals.grandTotalBaht}
        onSelectTab={setActiveTab}
      />

      <div className={activeTab === "product" ? "block" : "hidden"}>
        <QuickPoKeyPanel
          productOptions={productOptions}
          keyedByProductId={keyedByProductId}
          onAddCatalogProduct={handleAddCatalogProduct}
          onAdjustCatalogQty={handleAdjustCatalogQty}
          onSwitchCatalogUnit={handleSwitchCatalogUnit}
          onAddCustomItem={handleAddCustomItem}
        />
      </div>

      <div className={activeTab === "ordering" ? "block" : "hidden"}>
        <QuickPoOrderSummaryPanel
          rows={rows}
          form={form}
          summary={unitSummary}
          totals={draftTotals}
          saving={saving}
          err={err}
          onUpdateRow={handleUpdateRow}
          onRemoveRow={handleRemoveRow}
          onChangeForm={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          onBackToProducts={() => setActiveTab("product")}
          onSubmit={handleSubmit}
        />
      </div>

      {activeTab === "product" && rows.length > 0 && (
        <QuickPoStickyFooterBar
          summary={unitSummary}
          totals={draftTotals}
          onGoToOrdering={() => setActiveTab("ordering")}
        />
      )}
    </div>
  );
}
