import { describe, expect, it } from "vitest";
import {
  isLikelyShippingLine,
  matchParsedSlipToPoItems,
  verifySlipMath,
  type ParsedSupplierSlipData,
} from "@/domain/supplier-slip-matcher";

describe("supplier-slip-matcher", () => {
  it("detects shipping and foam-box lines accurately", () => {
    expect(isLikelyShippingLine("ลังโฟม+ค่าส่งถึงบ้าน(ราคา)")).toBe(true);
    expect(isLikelyShippingLine("ค่าจัดส่งรถเย็น")).toBe(true);
    expect(isLikelyShippingLine("พอร์คชอปKPบาร์บีคิว(ราคาส่ง)")).toBe(false);
    expect(isLikelyShippingLine("ส.แซลมอนฟีเล ครีมปารีส(ราคาส่ง)")).toBe(false);
  });

  it("verifies Ocha Steak Boss receipt math accurately", () => {
    const parsed: ParsedSupplierSlipData = {
      receiptNo: "T02003",
      printedAt: "03-12-2569 10:53",
      subtotalBaht: 1863,
      discountLabel: "ลด10% (10%)",
      discountBaht: 186.3,
      grandTotalBaht: 1676.7,
      totalQty: 35,
      items: [
        { name: "ส.หมูนุ่มP หมักพริกไทยดำ(ราคาส่ง)", qty: 2, unitPriceBaht: 31, lineTotalBaht: 62 },
        { name: "พอร์คชอปKPบาร์บีคิว(ราคาส่ง)", qty: 2, unitPriceBaht: 62, lineTotalBaht: 124 },
        { name: "ส.แซลมอนฟีเล ครีมปารีส(ราคาส่ง)", qty: 2, unitPriceBaht: 120, lineTotalBaht: 240 },
        { name: "แซลมอนสเต๊ก 3ซอส(ราคาขายส่ง)", qty: 1, unitPriceBaht: 176, lineTotalBaht: 176 },
        { name: "ส.ไก่นุ่มถุง5ชิ้น หมักพริกไทยดำ(ราคาโปร690601)", qty: 10, unitPriceBaht: 23, lineTotalBaht: 230 },
        { name: "ส.อีซีไก่Pซอสพริกไทย(ราคาส่ง)", qty: 2, unitPriceBaht: 33, lineTotalBaht: 66 },
        { name: "มันบดพร้อมเกรวี่(ราคาส่ง)", qty: 1, unitPriceBaht: 25, lineTotalBaht: 25 },
        { name: "ส.หมูนุ่มBig หมักพริกไทยดำ(ราคาโปร)", qty: 5, unitPriceBaht: 32, lineTotalBaht: 160 },
        { name: "ส.ไก่นุ่มBIG หมักพริกไทยดำ(ราคาส่ง6905)", qty: 5, unitPriceBaht: 36, lineTotalBaht: 180 },
        { name: "เป็ดย่าง1/4 สับเป็นชิ้น", qty: 2, unitPriceBaht: 195, lineTotalBaht: 390 },
        { name: "เปี๊ยะฟักถั่วไข่A(ราคาส่ง)", qty: 2, unitPriceBaht: 45, lineTotalBaht: 90 },
        { name: "ลังโฟม+ค่าส่งถึงบ้าน(ราคา)", qty: 1, unitPriceBaht: 120, lineTotalBaht: 120 },
      ],
    };

    const check = verifySlipMath(parsed);
    expect(check.isBalanced).toBe(true);
    expect(check.computedItemsSumBaht).toBe(1863);
    expect(check.computedTotalQty).toBe(35);
    expect(check.warnings).toHaveLength(0);
  });

  it("reports warnings when receipt totals do not reconcile", () => {
    const check = verifySlipMath({
      receiptNo: "T999",
      printedAt: "",
      subtotalBaht: 500,
      discountLabel: "",
      discountBaht: 50,
      grandTotalBaht: 400,
      totalQty: 5,
      items: [{ name: "หมูนุ่ม", qty: 3, unitPriceBaht: 100, lineTotalBaht: 300 }],
    });

    expect(check.isBalanced).toBe(false);
    expect(check.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("matches Ocha receipt lines to PO items, separates shipping, and marks new items as ADD_ITEM", () => {
    const parsed: ParsedSupplierSlipData = {
      receiptNo: "T02003",
      printedAt: "03-12-2569 10:53",
      subtotalBaht: 522,
      discountLabel: "ลด10%",
      discountBaht: 52.2,
      grandTotalBaht: 469.8,
      totalQty: 6,
      items: [
        { name: "พอร์คชอปKPบาร์บีคิว(ราคาส่ง)", qty: 2, unitPriceBaht: 62, lineTotalBaht: 124 },
        { name: "ส.แซลมอนฟีเล ครีมปารีส(ราคาส่ง)", qty: 2, unitPriceBaht: 120, lineTotalBaht: 240 },
        { name: "มันบดพร้อมเกรวี่(ราคาส่ง)", qty: 1, unitPriceBaht: 38, lineTotalBaht: 38 },
        { name: "ลังโฟม+ค่าส่งถึงบ้าน(ราคา)", qty: 1, unitPriceBaht: 120, lineTotalBaht: 120 },
      ],
    };

    const poItems = [
      { id: "po-1", productNameSnapshot: "พอร์คชอป KP บาร์บีคิว", orderedQty: 2, unitLabel: "ชิ้น" },
      { id: "po-2", productNameSnapshot: "แซลมอนฟีเล ครีมปารีส", orderedQty: 3, unitLabel: "ชิ้น" },
      { id: "po-3", productNameSnapshot: "เป็ดย่าง 1/4", orderedQty: 1, unitLabel: "ชิ้น" },
    ];

    const result = matchParsedSlipToPoItems(parsed, poItems);

    expect(result.detectedShippingBaht).toBe(120);
    expect(result.lines[0]?.action).toBe("UPDATE_ITEM");
    expect(result.lines[0]?.matchedPoItemId).toBe("po-1");
    expect(result.lines[1]?.action).toBe("UPDATE_ITEM");
    expect(result.lines[1]?.matchedPoItemId).toBe("po-2");
    expect(result.lines[2]?.action).toBe("ADD_ITEM");
    expect(result.lines[2]?.matchedPoItemId).toBeNull();
    expect(result.lines[3]?.action).toBe("SHIPPING");
    expect(result.unmatchedPoItemIds).toEqual(["po-3"]);
  });
});
