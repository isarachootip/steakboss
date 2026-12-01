"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { DEFAULT_QUICK_PO_SUPPLIER, type PoUnitOption } from "@/domain/quick-po";
import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import { toDateInputValue, type PoProductOption } from "./po-ui-helpers";
import { QuickPoKeyPanel, type KeyedSummaryBadge } from "./QuickPoKeyPanel";
import {
  QuickPoOrderSummaryPanel,
  type QuickOrderDraftRow,
  type QuickPoCustomerForm,
} from "./QuickPoOrderSummaryPanel";

export function QuickPoWorkspace({
  productOptions,
}: {
  productOptions: PoProductOption[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState<QuickOrderDraftRow[]>([]);
  const [form, setForm] = useState<QuickPoCustomerForm>({
    customerName: "",
    customerPhone: "",
    supplierName: DEFAULT_QUICK_PO_SUPPLIER,
    expectedDate: toDateInputValue(),
    customerType: "INDIVIDUAL",
    taxCompanyName: "",
    taxId: "",
    taxAddress: "",
    note: "",
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const keyedByProductId = useMemo(() => {
    const map = new Map<string, KeyedSummaryBadge>();
    for (const row of rows) {
      if (row.productId) {
        map.set(row.productId, { qty: row.orderedQty, unitLabel: row.unitLabel });
      }
    }
    return map;
  }, [rows]);

  function handleAddCatalogProduct(prod: PoProductOption, unit: PoUnitOption) {
    setErr(null);
    setRows((prev) => {
      const existing = prev.find((r) => r.productId === prod.id);
      if (existing) {
        return prev.map((r) =>
          r.productId === prod.id
            ? { ...r, orderedQty: r.orderedQty + 1, unitLabel: unit }
            : r
        );
      }
      return [
        ...prev,
        {
          key: `prod-${prod.id}`,
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          packSize: prod.packSize,
          orderedQty: 1,
          unitLabel: unit,
          itemNote: "",
        },
      ];
    });
  }

  function handleAddCustomItem(name: string, qty: number, unit: PoUnitOption) {
    setErr(null);
    setRows((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: null,
        sku: "CUSTOM",
        name,
        orderedQty: qty,
        unitLabel: unit,
        itemNote: "",
      },
    ]);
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
      body: JSON.stringify({
        ...form,
        items: rows.map((r) => ({
          productId: r.productId,
          customName: r.productId ? "" : r.name.trim(),
          orderedQty: Number(r.orderedQty),
          unitLabel: r.unitLabel,
          itemNote: r.itemNote.trim(),
        })),
      }),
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/purchase-orders"
            className="inline-flex items-center gap-1.5 text-xs text-sb-mute hover:text-sb-ink mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> กลับไปรายการใบสั่งซื้อ (PO)
          </Link>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl">
            เปิด Quick PO ขอราคา SteakBoss
          </h1>
          <p className="text-xs sm:text-sm text-sb-mute">
            ฝั่งซ้ายเลือกหมวดและ Key สินค้า (ชิ้น/แพ็ค) ➔ ฝั่งขวาแสดงยอดสั่งซื้อแบบเรียลไทม์
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          <QuickPoKeyPanel
            productOptions={productOptions}
            keyedByProductId={keyedByProductId}
            onAddCatalogProduct={handleAddCatalogProduct}
            onAddCustomItem={handleAddCustomItem}
          />
        </div>
        <div className="lg:col-span-5">
          <QuickPoOrderSummaryPanel
            rows={rows}
            form={form}
            saving={saving}
            err={err}
            onUpdateRow={handleUpdateRow}
            onRemoveRow={handleRemoveRow}
            onChangeForm={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
            onSubmit={handleSubmit}
          />
        </div>
      </div>
    </div>
  );
}
