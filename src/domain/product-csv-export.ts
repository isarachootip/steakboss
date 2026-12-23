import { calculateGrossMargin } from "./pricing";

export interface ProductCsvRowInput {
  sku: string;
  name: string;
  subtitle: string;
  categorySlug: string;
  categoryName: string;
  weightGrams: number;
  packSize: number;
  isBundle: boolean;
  priceBaht: number;
  wholesalePriceBaht: number;
  bulkPriceBaht: number | null;
  bulkMinQty: number;
  costBaht?: number;
  availableStock: number;
  isActive: boolean;
}

export type ProductStockFilter = "all" | "in_stock" | "out_of_stock";

export interface ProductExportFilter {
  category?: string;
  q?: string;
  stock?: ProductStockFilter;
}

export interface ProductStockCounts {
  total: number;
  inStock: number;
  outOfStock: number;
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function formatCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '""';
  }
  if (typeof value === "number") {
    return `"${Number.isFinite(value) ? value : ""}"`;
  }
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function countProductsByStock<
  T extends Pick<ProductCsvRowInput, "availableStock">,
>(products: readonly T[]): ProductStockCounts {
  let inStock = 0;
  for (const p of products) {
    if (p.availableStock > 0) inStock += 1;
  }
  return {
    total: products.length,
    inStock,
    outOfStock: products.length - inStock,
  };
}

export function buildProductsExportHref(filter: ProductExportFilter): string {
  const params = new URLSearchParams();
  const category = filter.category?.trim();
  const q = filter.q?.trim();
  if (category && category !== "all") params.set("category", category);
  if (filter.stock && filter.stock !== "all") params.set("stock", filter.stock);
  if (q) params.set("q", q);
  const qs = params.toString();
  return qs ? `/api/admin/products/export-csv?${qs}` : "/api/admin/products/export-csv";
}

export function filterProductsForExport<
  T extends Pick<
    ProductCsvRowInput,
    "categorySlug" | "name" | "sku" | "subtitle" | "availableStock"
  >,
>(products: readonly T[], filter: ProductExportFilter): T[] {
  const category = filter.category?.trim();
  const q = filter.q?.trim().toLowerCase() ?? "";
  const stock = filter.stock ?? "all";

  return products.filter((p) => {
    if (category && category !== "all" && p.categorySlug !== category) {
      return false;
    }
    if (stock === "in_stock" && p.availableStock <= 0) {
      return false;
    }
    if (stock === "out_of_stock" && p.availableStock > 0) {
      return false;
    }
    if (!q) return true;
    return `${p.name} ${p.sku} ${p.subtitle}`.toLowerCase().includes(q);
  });
}

export function buildProductsPriceCsv(
  products: readonly ProductCsvRowInput[],
  options: { includeCost: boolean }
): string {
  const { includeCost } = options;

  const headers: string[] = [
    "SKU",
    "ชื่อสินค้า",
    "หมวดหมู่",
    "น้ำหนัก (กรัม)",
    "จำนวน/แพ็ค",
    "ประเภท",
    "ราคาปลีกแช่แข็ง (บาท)",
    "ราคาส่ง (บาท)",
    "ราคาโปรยกลัง (บาท)",
    "ขั้นต่ำโปรยกลัง",
    ...(includeCost
      ? ["ต้นทุน (บาท)", "กำไรปลีก (บาท)", "Margin ปลีก (%)"]
      : []),
    "สต็อกคงเหลือ",
    "สถานะเปิดขาย",
  ];

  const rows = products.map((p) => {
    const hasBulk = p.bulkPriceBaht !== null && p.bulkMinQty > 0;
    const costColumns: Array<string | number> = [];

    if (includeCost) {
      const cost = p.costBaht ?? 0;
      const margin = calculateGrossMargin(p.priceBaht, cost);
      costColumns.push(cost, margin.grossProfitBaht, margin.marginPercent);
    }

    const cells: Array<string | number | null> = [
      p.sku,
      p.name,
      p.categoryName,
      p.weightGrams,
      p.packSize,
      p.isBundle ? "เซ็ต" : "เดี่ยว",
      p.priceBaht,
      p.wholesalePriceBaht > 0 ? p.wholesalePriceBaht : "",
      hasBulk ? p.bulkPriceBaht : "",
      hasBulk ? p.bulkMinQty : "",
      ...costColumns,
      p.availableStock,
      p.isActive ? "เปิดขาย" : "ปิดขาย",
    ];

    return cells.map(formatCsvCell).join(",");
  });

  const headerLine = headers.map(formatCsvCell).join(",");
  return "\uFEFF" + [headerLine, ...rows].join("\n");
}
