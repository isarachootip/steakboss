import { describe, expect, it } from "vitest";
import { formatPoForSupplierLineText } from "@/domain/po-text-formatter";

describe("formatPoForSupplierLineText", () => {
  it("formats PO items, expected date, unit summary, and note without customer info", () => {
    const text = formatPoForSupplierLineText({
      poNo: "PO-202612-0005",
      supplierName: "บริษัท SteakBoss",
      expectedDate: "2026-12-05T00:00:00.000Z",
      note: "ส่งก่อนเที่ยง แพ็กลังโฟม",
      items: [
        {
          productNameSnapshot: "พอร์คชอป KP บาร์บีคิว",
          orderedQty: 2,
          unitLabel: "แพ็ค",
          itemNote: "",
        },
        {
          productNameSnapshot: "ส.หมูนุ่มP หมักพริกไทยดำ",
          orderedQty: 5,
          unitLabel: "ชิ้น",
          itemNote: "ขอชิ้นใหญ่",
        },
      ],
    });

    expect(text).toContain("PO-202612-0005");
    expect(text).toContain("1. พอร์คชอป KP บาร์บีคิว × 2 แพ็ค");
    expect(text).toContain("2. ส.หมูนุ่มP หมักพริกไทยดำ × 5 ชิ้น (ขอชิ้นใหญ่)");
    expect(text).toContain("รวมทั้งหมด: 2 รายการ");
    expect(text).toContain("5 ชิ้น");
    expect(text).toContain("2 แพ็ค");
    expect(text).toContain("หมายเหตุ: ส่งก่อนเที่ยง แพ็กลังโฟม");
    expect(text).toContain("บิล/สลิป");
  });

  it("omits note line when PO note is blank", () => {
    const text = formatPoForSupplierLineText({
      poNo: "PO-202612-0006",
      supplierName: "โรงงานอ่างทอง",
      expectedDate: "2026-12-06T00:00:00.000Z",
      note: "   ",
      items: [
        {
          productNameSnapshot: "มันบดพร้อมเกรวี่",
          orderedQty: 3,
          unitLabel: "ชิ้น",
          itemNote: "",
        },
      ],
    });

    expect(text).not.toContain("หมายเหตุ:");
    expect(text).toContain("1. มันบดพร้อมเกรวี่ × 3 ชิ้น");
  });
});
