import { describe, expect, it } from "vitest";
import {
  isFreebieSlipLine,
  matchParsedSlipToCatalogProducts,
} from "@/domain/quick-po-slip-matcher";
import type { ParsedSupplierSlipData } from "@/domain/supplier-slip-types";

describe("quick-po-slip-matcher", () => {
  it("identifies freebie lines with lineTotalBaht <= 1 baht", () => {
    expect(isFreebieSlipLine(0)).toBe(true);
    expect(isFreebieSlipLine(0.5)).toBe(true);
    expect(isFreebieSlipLine(1)).toBe(true);
    expect(isFreebieSlipLine(1.01)).toBe(false);
    expect(isFreebieSlipLine(90)).toBe(false);
  });

  it("imports all items from Ocha T02004 including 0-baht freebie and separates shipping/box expense", () => {
    const parsed: ParsedSupplierSlipData = {
      receiptNo: "T02004",
      printedAt: "21-12-2569 13:40",
      customerName: "คุณแหม่ม",
      customerPhone: "09xxxx6292",
      subtotalBaht: 3890,
      discountLabel: "ลด10% (10%)",
      discountBaht: 389,
      grandTotalBaht: 3501,
      totalQty: 151,
      items: [
        { name: "ส.หมูนุ่มBig หมักพริกไทยดำ(ราคาโปร)", qty: 10, unitPriceBaht: 32, lineTotalBaht: 320 },
        { name: "พอร์คชอปKPหมักพริกไทยดำ(โปรพิเศษ)", qty: 10, unitPriceBaht: 40, lineTotalBaht: 400 },
        { name: "ส.หมูK แถม เกรวี่(ราคาโปร10ชิ้น)", qty: 10, unitPriceBaht: 49, lineTotalBaht: 490 },
        { name: "ส.ไก่คลีนP หมักพริกไทยดำ(ราคาส่ง)", qty: 10, unitPriceBaht: 29, lineTotalBaht: 290 },
        { name: "ส.ไก่นุ่มBIG หมักพริกไทยดำ(ราคาส่ง6905)", qty: 10, unitPriceBaht: 36, lineTotalBaht: 360 },
        { name: "ส.อีซี เนื้อสันP/ริบอาย หมักพริกไทยดำ(โปรพิเศษ0969)", qty: 10, unitPriceBaht: 48, lineTotalBaht: 480 },
        { name: "ส.เนื้อสันBIG เกรวี่(โปรสเต๊กเนื้อ)", qty: 10, unitPriceBaht: 85, lineTotalBaht: 850 },
        { name: "ส.อีซี คู่หู หมู+ไก่(ราคาโปร680412)", qty: 10, unitPriceBaht: 41, lineTotalBaht: 410 },
        { name: "มินิสเต๊กไก่(ราคาขายส่ง)", qty: 10, unitPriceBaht: 9, lineTotalBaht: 90 },
        { name: "มินิสเต๊กหมู(ราคาส่ง)", qty: 10, unitPriceBaht: 12, lineTotalBaht: 120 },
        { name: "ลังโฟม+ค่าส่งถึงบ้าน(ราคา)", qty: 1, unitPriceBaht: 80, lineTotalBaht: 80 },
        { name: "น้ำซอสข้าวผัดสเต็ก30g", qty: 50, unitPriceBaht: 0, lineTotalBaht: 0 },
      ],
    };

    const catalog = [
      { id: "p-1", sku: "SB-PORK-BIG", name: "หมูนุ่ม Big หมักพริกไทยดำ" },
      { id: "p-2", sku: "SB-MINI-CHK", name: "มินิสเต๊กไก่" },
      { id: "p-3", sku: "SB-MINI-PRK", name: "มินิสเต๊กหมู" },
    ];

    const result = matchParsedSlipToCatalogProducts(parsed, catalog);

    expect(result.mathCheck.isBalanced).toBe(true);
    expect(result.detectedShippingBaht).toBe(80);
    expect(result.freebieCount).toBe(1);
    expect(result.matchedCatalogCount).toBe(3);

    const shippingLine = result.lines.find((l) => l.receiptName.includes("ลังโฟม"));
    expect(shippingLine?.action).toBe("SHIPPING");
    expect(shippingLine?.isFreebie).toBe(false);

    const freebieLine = result.lines.find((l) => l.receiptName.includes("น้ำซอส"));
    expect(freebieLine?.action).toBe("IMPORT_CUSTOM");
    expect(freebieLine?.isFreebie).toBe(true);
    expect(freebieLine?.qty).toBe(50);
    expect(freebieLine?.unitPriceBaht).toBe(0);
    expect(freebieLine?.lineTotalBaht).toBe(0);
  });
});
