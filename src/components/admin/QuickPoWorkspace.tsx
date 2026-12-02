"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import {
  parseDecimalValue,
  parsePositiveIntValue,
} from "@/domain/numeric-input";
import {
  calculateQuickPoDraftTotals,
  summarizeQuickPoUnits,
  type PoUnitOption,
} from "@/domain/quick-po";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import type { PoProductOption } from "./po-ui-helpers";
import {
  buildQuickPoPayload,
  createCustomDraftRow,
  createInitialQuickPoForm,
  upsertCatalogDraftRow,
  type KeyedSummaryBadge,
  type QuickOrderDraftRow,
  type QuickPoCustomerForm,
} from "./quick-po-draft-types";
import { QuickPoKeyPanel } from "./QuickPoKeyPanel";
import {
  QuickPoMobileStickyBar,
  QuickPoMobileTabs,
  type QuickPoMobileTab,
} from "./QuickPoMobileChrome";
import { QuickPoOrderSummaryPanel } from "./QuickPoOrderSummaryPanel";

export function QuickPoWorkspace({
  productOptions,
}: {
  productOptions: PoProductOption[];
}) {
  const router = useRouter();
  const [mobileTab, setMobileTab] = useState<QuickPoMobileTab>("pick");
  const [rows, setRows] = useState<QuickOrderDraftRow[]>([]);
  const [form, setForm] = useState<QuickPoCustomerForm>(createInitialQuickPoForm);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const keyedByProductId = useMemo(() => {
    const map = new Map<string, KeyedSummaryBadge>();
    for (const row of rows) {
      if (row.productId) {
        map.set(row.productId, {
          qty: parsePositiveIntValue(row.qtyText, 1),
          unitLabel: row.unitLabel,
        });
      }
    }
    return map;
  }, [rows]);

  const unitSummary = useMemo(
    () =>
      summarizeQuickPoUnits(
        rows.map((r) => ({
          orderedQty: parsePositiveIntValue(r.qtyText, 1),
          unitLabel: r.unitLabel,
        }))
      ),
    [rows]
  );

  const draftTotals = useMemo(
    () =>
      calculateQuickPoDraftTotals(
        rows.map((r) => ({
          orderedQty: parsePositiveIntValue(r.qtyText, 1),
          unitCostBaht: parseDecimalValue(r.unitPriceText),
        })),
        form.customerType
      ),
    [rows, form.customerType]
  );

  function handleAddCatalogProduct(prod: PoProductOption, unit: PoUnitOption) {
    setErr(null);
    setRows((prev) => upsertCatalogDraftRow(prev, prod, unit));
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
    setSaving(false);
    if (!res.ok || !data.purchaseOrder) {
      setErr(data.error || "สร้าง Quick PO ไม่สำเร็จ");
      return;
    }
    router.push(`/admin/purchase-orders/${data.purchaseOrder.id}`);
  }

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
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
          เลือกหมวดหมู่ ➔ ค้นหาและกดเพิ่มสินค้า (ดึงราคาส่งอ้างอิงอัตโนมัติถ้ามี) ➔ ตรวจสอบยอดรวมก่อนส่งโรงงาน
        </p>
      </div>

      <QuickPoMobileTabs
        activeTab={mobileTab}
        lineCount={rows.length}
        grandTotalBaht={draftTotals.grandTotalBaht}
        onSelectTab={setMobileTab}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className={`lg:col-span-5 ${mobileTab === "pick" ? "block" : "hidden lg:block"}`}>
          <QuickPoKeyPanel
            productOptions={productOptions}
            keyedByProductId={keyedByProductId}
            onAddCatalogProduct={handleAddCatalogProduct}
            onAddCustomItem={handleAddCustomItem}
          />
        </div>
        <div className={`lg:col-span-7 ${mobileTab === "summary" ? "block" : "hidden lg:block"}`}>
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
            onSubmit={handleSubmit}
          />
        </div>
      </div>

      {mobileTab === "pick" && rows.length > 0 && (
        <QuickPoMobileStickyBar
          summary={unitSummary}
          totals={draftTotals}
          onGoToSummary={() => setMobileTab("summary")}
        />
      )}
    </div>
  );
}
