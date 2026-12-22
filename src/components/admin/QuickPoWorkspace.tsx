"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, FileUp } from "lucide-react";
import type { PoUnitOption } from "@/domain/quick-po";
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
import { requestCreateQuickPo } from "./quick-po-api";
import type { QuickPoCategoryItem } from "./QuickPoCustomItemForm";
import { QuickPoKeyPanel } from "./QuickPoKeyPanel";
import { QuickPoOrderSummaryPanel } from "./QuickPoOrderSummaryPanel";
import { QuickPoSlipImportModal } from "./QuickPoSlipImportModal";
import {
  QuickPoStickyFooterBar,
  QuickPoTabBar,
  type QuickPoTab,
} from "./QuickPoTabChrome";

export function QuickPoWorkspace({
  productOptions,
  categories,
}: {
  productOptions: PoProductOption[];
  categories: readonly QuickPoCategoryItem[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<QuickPoTab>("product");
  const [catalogProducts, setCatalogProducts] = useState<PoProductOption[]>(productOptions);
  const [rows, setRows] = useState<QuickOrderDraftRow[]>([]);
  const [form, setForm] = useState<QuickPoCustomerForm>(createInitialQuickPoForm);
  const [saving, setSaving] = useState(false);
  const [showSlipImport, setShowSlipImport] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [recentFeedback, setRecentFeedback] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (rows.length === 0 || saving) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [rows.length, saving]);

  function flashFeedback(message: string) {
    setRecentFeedback(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setRecentFeedback(null), 4000);
  }

  const keyedByProductId = useMemo(() => buildKeyedProductMap(rows), [rows]);
  const customRows = useMemo(() => rows.filter((r) => r.productId === null), [rows]);
  const { summary: unitSummary, totals: draftTotals } = useMemo(
    () => computeDraftSummaryAndTotals(rows, form.customerType),
    [rows, form.customerType]
  );

  function addCatalogAndNotify(prod: PoProductOption, qty: number, unit: PoUnitOption, label: string) {
    setErr(null);
    setCatalogProducts((prev) => (prev.some((p) => p.id === prod.id) ? prev : [...prev, prod]));
    setRows((prev) => upsertCatalogDraftRow(prev, prod, unit, qty));
    flashFeedback(label);
  }

  function updateRow(key: string, patch: Partial<QuickOrderDraftRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (rows.length === 0) return setErr("กรุณาเพิ่มรายการสินค้าอย่างน้อย 1 รายการ");
    setSaving(true);
    const result = await requestCreateQuickPo(buildQuickPoPayload(form, rows));
    if (!result.ok) {
      setSaving(false);
      return setErr(result.error);
    }
    router.push(`/admin/purchase-orders/${result.purchaseOrder.id}`);
  }

  return (
    <div className={`space-y-4 ${activeTab === "product" && rows.length > 0 ? "pb-24" : "pb-6"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/purchase-orders" className="inline-flex items-center gap-1.5 text-xs text-sb-mute hover:text-sb-ink mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> กลับไปรายการใบสั่งซื้อ (PO)
          </Link>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl">เปิด Quick PO ส่งโรงงาน SteakBoss</h1>
          <p className="text-xs sm:text-sm text-sb-mute">
            Tab Product: เลือกหมวด ค้นหา กดเพิ่ม ➔ Tab Ordering: ตรวจราคาอ้างอิง ยอดรวม และส่งโรงงาน
          </p>
        </div>
        <button type="button" onClick={() => setShowSlipImport(true)} className="sb-btn text-xs sm:text-sm">
          <FileUp className="w-4 h-4" /> นำเข้าใบ Order ➔ เปิด PO เข้าสต็อก (AI)
        </button>
      </div>

      <QuickPoTabBar
        activeTab={activeTab}
        lineCount={rows.length}
        grandTotalBaht={draftTotals.grandTotalBaht}
        onSelectTab={setActiveTab}
      />

      <div className={activeTab === "product" ? "block" : "hidden"}>
        <QuickPoKeyPanel
          productOptions={catalogProducts}
          categories={categories}
          keyedByProductId={keyedByProductId}
          customRows={customRows}
          recentFeedback={recentFeedback}
          onAddCatalogProduct={(prod, unit) => {
            setErr(null);
            setRows((prev) => upsertCatalogDraftRow(prev, prod, unit, 1));
          }}
          onAdjustCatalogQty={(id, delta) => setRows((prev) => adjustCatalogDraftQty(prev, id, delta))}
          onSwitchCatalogUnit={(id, unit) => setRows((prev) => switchCatalogDraftUnit(prev, id, unit))}
          onCreatedDraftProduct={(prod, qty, unit) =>
            addCatalogAndNotify(
              prod,
              qty,
              unit,
              `บันทึก "${prod.name}" (${prod.sku}) เข้า Product Master (Draft) และเพิ่ม ×${qty} ${unit} เข้า Tab Ordering แล้ว`
            )
          }
          onUseExistingProduct={(prod, qty, unit) =>
            addCatalogAndNotify(
              prod,
              qty,
              unit,
              `ใช้สินค้าเดิม "${prod.name}" (${prod.sku}) เพิ่ม ×${qty} ${unit} เข้า Tab Ordering แล้ว`
            )
          }
          onAddCustomItem={(name, qty, unit, price) => {
            setErr(null);
            setRows((prev) => [...prev, createCustomDraftRow(name, qty, unit, price)]);
            flashFeedback(`เพิ่มรายการพิมพ์เอง "${name}" ×${qty} ${unit} เข้า Tab Ordering แล้ว`);
          }}
          onUpdateCustomRow={updateRow}
          onRemoveCustomRow={removeRow}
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
          onUpdateRow={updateRow}
          onRemoveRow={removeRow}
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

      {showSlipImport && (
        <QuickPoSlipImportModal
          productOptions={catalogProducts}
          onClose={() => setShowSlipImport(false)}
          onCreated={(created) => {
            setShowSlipImport(false);
            router.push(`/admin/purchase-orders/${created.id}`);
          }}
        />
      )}
    </div>
  );
}
