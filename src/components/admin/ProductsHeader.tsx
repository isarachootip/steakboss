"use client";

import Link from "next/link";
import { ClipboardList, Download, Plus, Upload } from "lucide-react";

interface ProductsHeaderProps {
  totalCount: number;
  filteredCount: number;
  hasFilter: boolean;
  canEdit: boolean;
  exportHref: string;
  onOpenCsvImport: () => void;
  onCreateProduct: () => void;
}

export function ProductsHeader({
  totalCount,
  filteredCount,
  hasFilter,
  canEdit,
  exportHref,
  onOpenCsvImport,
  onCreateProduct,
}: ProductsHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="font-display font-extrabold text-3xl">
          จัดการสินค้าและใบราคา ({totalCount} รายการ)
        </h1>
        <p className="text-sm text-sb-mute">
          รองรับราคาปลีกแช่แข็ง · ราคาส่ง · โปรยกลัง และการนำเข้า/ส่งออกใบราคา CSV
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/purchase-orders" className="sb-btn-dark text-sm">
          <ClipboardList className="w-4 h-4" /> สร้าง / รับเข้า PO
        </Link>
        {canEdit && (
          <>
            <a
              href={exportHref}
              download
              className="sb-btn-ghost text-sm"
              title="ส่งออกใบราคาสินค้าเป็นไฟล์ CSV สำหรับเปิดตรวจเช็คใน Excel"
            >
              <Download className="w-4 h-4" />{" "}
              {hasFilter ? `Export CSV (${filteredCount})` : "Export CSV"}
            </a>
            <button
              type="button"
              onClick={onOpenCsvImport}
              className="sb-btn-ghost text-sm"
            >
              <Upload className="w-4 h-4" /> นำเข้าใบราคา CSV
            </button>
            <button
              type="button"
              onClick={onCreateProduct}
              className="sb-btn text-sm"
            >
              <Plus className="w-4 h-4" /> เพิ่มสินค้าใหม่
            </button>
          </>
        )}
      </div>
    </div>
  );
}
