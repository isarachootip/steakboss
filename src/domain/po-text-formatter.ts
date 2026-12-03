import { summarizeQuickPoUnits } from "./quick-po";

export interface SupplierLineTextItem {
  productNameSnapshot: string;
  orderedQty: number;
  unitLabel: string;
  itemNote?: string;
}

export interface SupplierLineTextInput {
  poNo: string;
  supplierName: string;
  expectedDate: string | Date;
  note?: string;
  items: ReadonlyArray<SupplierLineTextItem>;
}

function formatExpectedDateThai(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("th-TH", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });
}

export function formatPoForSupplierLineText(input: SupplierLineTextInput): string {
  const summary = summarizeQuickPoUnits(input.items);
  const unitParts: string[] = [];
  if (summary.totalPieces > 0) unitParts.push(`${summary.totalPieces} ชิ้น`);
  if (summary.totalPacks > 0) unitParts.push(`${summary.totalPacks} แพ็ค`);
  if (summary.otherCount > 0) unitParts.push(`${summary.otherCount} หน่วยอื่นๆ`);

  const lines: string[] = [
    `📋 ใบสั่งซื้อสินค้า (${input.poNo})`,
    `ผู้รับออเดอร์: ${input.supplierName}`,
    `กำหนดส่ง: ${formatExpectedDateThai(input.expectedDate)}`,
    "",
    "รายการสินค้า:",
  ];

  input.items.forEach((item, index) => {
    const noteSuffix = item.itemNote?.trim() ? ` (${item.itemNote.trim()})` : "";
    lines.push(
      `${index + 1}. ${item.productNameSnapshot} × ${item.orderedQty} ${item.unitLabel}${noteSuffix}`
    );
  });

  lines.push("");
  const unitSummaryText = unitParts.length > 0 ? ` (${unitParts.join(" · ")})` : "";
  lines.push(`รวมทั้งหมด: ${summary.lineCount} รายการ${unitSummaryText}`);

  const trimmedNote = input.note?.trim();
  if (trimmedNote) {
    lines.push(`หมายเหตุ: ${trimmedNote}`);
  }

  lines.push("");
  lines.push("รบกวนออกบิล/สลิป Order ส่งกลับมาเพื่อยืนยันราคาและค่าขนส่งครับ 🙏");

  return lines.join("\n");
}
