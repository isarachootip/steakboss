"use client";

import { useMemo, useState } from "react";
import type { EnrichedProduct } from "@/services/product.service";
import {
  buildProductsExportHref,
  countProductsByStock,
  filterProductsForExport,
  type ProductStockFilter,
} from "@/domain/product-csv-export";
import { StockAdjustModal } from "./StockAdjustModal";
import { StockMovementModal } from "./StockMovementModal";
import { CsvPriceImportModal } from "./CsvPriceImportModal";
import { ProductEditModal } from "./ProductEditModal";
import { ProductsFilterBar, type ProductCategoryOption } from "./ProductsFilterBar";
import { ProductsHeader } from "./ProductsHeader";
import { ProductsTable } from "./ProductsTable";

export function ProductsManager({
  initialProducts,
  categories,
  includeCost,
  canEdit,
}: {
  initialProducts: EnrichedProduct[];
  categories: ProductCategoryOption[];
  includeCost: boolean;
  canEdit: boolean;
}) {
  const [products, setProducts] = useState(initialProducts);
  const [stockTarget, setStockTarget] = useState<EnrichedProduct | null>(null);
  const [movementTarget, setMovementTarget] = useState<EnrichedProduct | null>(null);
  const [editTarget, setEditTarget] = useState<EnrichedProduct | "CREATE" | null>(null);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [catFilter, setCatFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState<ProductStockFilter>("all");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/admin/products");
    if (res.ok) {
      const data = (await res.json()) as { products: EnrichedProduct[] };
      setProducts(data.products);
    }
  }

  async function quickPatch(id: string, patch: Record<string, unknown>) {
    const res = await fetch(`/api/admin/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setMsg("บันทึกสถานะสินค้าแล้ว");
      await refresh();
    }
  }

  async function handleDelete(product: EnrichedProduct) {
    if (!window.confirm(`ยืนยันการลบสินค้า "${product.name}" (${product.sku}) หรือไม่?`)) {
      return;
    }
    const res = await fetch(`/api/admin/products/${product.id}`, {
      method: "DELETE",
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setMsg(data.error || "ลบสินค้าไม่สำเร็จ");
      return;
    }
    setMsg(`ลบสินค้า "${product.name}" เรียบร้อยแล้ว`);
    await refresh();
  }

  const stockCounts = useMemo(() => countProductsByStock(products), [products]);

  const filtered = useMemo(
    () =>
      filterProductsForExport(products, {
        category: catFilter,
        q: search,
        stock: stockFilter,
      }),
    [products, catFilter, search, stockFilter]
  );

  const hasFilter =
    catFilter !== "all" || stockFilter !== "all" || search.trim().length > 0;

  const exportHref = useMemo(
    () =>
      buildProductsExportHref({
        category: catFilter,
        stock: stockFilter,
        q: search,
      }),
    [catFilter, stockFilter, search]
  );

  function resetFilters() {
    setSearch("");
    setCatFilter("all");
    setStockFilter("all");
  }

  return (
    <div className="space-y-5">
      <ProductsHeader
        totalCount={products.length}
        filteredCount={filtered.length}
        hasFilter={hasFilter}
        canEdit={canEdit}
        exportHref={exportHref}
        onOpenCsvImport={() => setShowCsvModal(true)}
        onCreateProduct={() => setEditTarget("CREATE")}
      />

      {msg && (
        <div className="rounded-xl bg-sb-panel2 border border-sb-pink/40 px-4 py-2.5 text-sm text-sb-pink2">
          {msg}
        </div>
      )}

      <ProductsFilterBar
        search={search}
        onSearchChange={setSearch}
        catFilter={catFilter}
        onCatFilterChange={setCatFilter}
        stockFilter={stockFilter}
        onStockFilterChange={setStockFilter}
        categories={categories}
        stockCounts={stockCounts}
        filteredCount={filtered.length}
        hasFilter={hasFilter}
        onResetFilters={resetFilters}
      />

      <ProductsTable
        products={filtered}
        includeCost={includeCost}
        canEdit={canEdit}
        onToggleActive={(id, isActive) => quickPatch(id, { isActive })}
        onEdit={(p) => setEditTarget(p)}
        onAdjustStock={(p) => setStockTarget(p)}
        onViewMovements={(p) => setMovementTarget(p)}
        onDelete={handleDelete}
      />

      {stockTarget && (
        <StockAdjustModal
          product={stockTarget}
          onClose={() => setStockTarget(null)}
          onDone={async (m) => { setMsg(m); await refresh(); }}
        />
      )}
      {movementTarget && (
        <StockMovementModal
          product={movementTarget}
          onClose={() => setMovementTarget(null)}
          onOpenAdjust={(p) => setStockTarget(p)}
        />
      )}
      {editTarget && (
        <ProductEditModal
          target={editTarget === "CREATE" ? null : editTarget}
          categories={categories}
          includeCost={includeCost}
          onClose={() => setEditTarget(null)}
          onSaved={async (m) => { setMsg(m); await refresh(); }}
        />
      )}
      {showCsvModal && (
        <CsvPriceImportModal
          onClose={() => setShowCsvModal(false)}
          onDone={async (m) => { setMsg(m); await refresh(); }}
        />
      )}
    </div>
  );
}
