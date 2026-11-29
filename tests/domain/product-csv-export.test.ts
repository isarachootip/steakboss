import { describe, expect, it } from "vitest";
import {
  buildProductsPriceCsv,
  filterProductsForExport,
  type ProductCsvRowInput,
} from "@/domain/product-csv-export";

const SAMPLE_PRODUCTS: ProductCsvRowInput[] = [
  {
    sku: "SB-PK-001",
    name: 'พอร์คชอป "สูตรพิเศษ", คลาสสิก',
    subtitle: "หมูสันนอกติดกระดูก",
    categorySlug: "pork",
    categoryName: "สเต๊กหมู",
    weightGrams: 180,
    packSize: 1,
    isBundle: false,
    priceBaht: 65,
    wholesalePriceBaht: 52,
    bulkPriceBaht: 50,
    bulkMinQty: 10,
    costBaht: 39,
    availableStock: 24,
    isActive: true,
  },
  {
    sku: "SB-SET-001",
    name: "=CMDเซ็ตสุดคุ้ม",
    subtitle: "ชุด 4 ชิ้นขายดี",
    categorySlug: "bundle",
    categoryName: "เซ็ตสุดคุ้ม",
    weightGrams: 720,
    packSize: 4,
    isBundle: true,
    priceBaht: 179,
    wholesalePriceBaht: 0,
    bulkPriceBaht: null,
    bulkMinQty: 0,
    costBaht: 200,
    availableStock: 5,
    isActive: false,
  },
];

describe("product CSV export", () => {
  it("exports UTF-8 BOM, price tiers, cost, and margin columns when includeCost is true", () => {
    const csv = buildProductsPriceCsv(SAMPLE_PRODUCTS, { includeCost: true });

    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\n");
    expect(lines).toHaveLength(3);

    expect(lines[0]).toContain('"SKU"');
    expect(lines[0]).toContain('"ราคาปลีกแช่แข็ง (บาท)"');
    expect(lines[0]).toContain('"ราคาส่ง (บาท)"');
    expect(lines[0]).toContain('"ราคาโปรยกลัง (บาท)"');
    expect(lines[0]).toContain('"ขั้นต่ำโปรยกลัง"');
    expect(lines[0]).toContain('"ต้นทุน (บาท)"');
    expect(lines[0]).toContain('"กำไรปลีก (บาท)"');
    expect(lines[0]).toContain('"Margin ปลีก (%)"');

    // First row: retail 65, wholesale 52, bulk 50 (10), cost 39 -> profit 26, margin 40
    expect(lines[1]).toBe(
      '"SB-PK-001","พอร์คชอป ""สูตรพิเศษ"", คลาสสิก","สเต๊กหมู","180","1","เดี่ยว","65","52","50","10","39","26","40","24","เปิดขาย"'
    );

    // Second row: formula injection neutralized on text cell, negative profit preserved as number
    expect(lines[2]).toBe(
      '"SB-SET-001","\'=CMDเซ็ตสุดคุ้ม","เซ็ตสุดคุ้ม","720","4","เซ็ต","179","","","","200","-21","-11.7","5","ปิดขาย"'
    );
  });

  it("omits cost and margin columns when includeCost is false", () => {
    const csv = buildProductsPriceCsv(SAMPLE_PRODUCTS, { includeCost: false });
    const lines = csv.slice(1).split("\n");

    expect(lines[0]).not.toContain("ต้นทุน");
    expect(lines[0]).not.toContain("กำไร");
    expect(lines[0]).not.toContain("Margin");
    expect(lines[1]).toBe(
      '"SB-PK-001","พอร์คชอป ""สูตรพิเศษ"", คลาสสิก","สเต๊กหมู","180","1","เดี่ยว","65","52","50","10","24","เปิดขาย"'
    );
  });

  it("filters products by category slug and search query", () => {
    expect(filterProductsForExport(SAMPLE_PRODUCTS, {})).toHaveLength(2);
    expect(
      filterProductsForExport(SAMPLE_PRODUCTS, { category: "all", q: "" })
    ).toHaveLength(2);

    const porkOnly = filterProductsForExport(SAMPLE_PRODUCTS, {
      category: "pork",
    });
    expect(porkOnly.map((p) => p.sku)).toEqual(["SB-PK-001"]);

    const bySku = filterProductsForExport(SAMPLE_PRODUCTS, {
      q: "sb-set-001",
    });
    expect(bySku.map((p) => p.sku)).toEqual(["SB-SET-001"]);

    const bySubtitle = filterProductsForExport(SAMPLE_PRODUCTS, {
      q: "สันนอก",
    });
    expect(bySubtitle.map((p) => p.sku)).toEqual(["SB-PK-001"]);
  });
});
