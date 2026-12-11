import type { MissingDraftField } from "@/domain/jessy-order-draft";
import { formatBaht } from "@/lib/format";
import type {
  LineFlexBubble,
  LineQuickReply,
  LineQuickReplyItem,
} from "./line-flex";

export interface JessySummaryLine {
  productName: string;
  quantity: number;
  unitPriceBaht: number;
  lineTotalBaht: number;
}

export interface JessySummaryFlexParams {
  lines: JessySummaryLine[];
  pricingTier: string;
  subtotalBaht: number;
  discountBaht: number;
  shippingBaht: number;
  totalBaht: number;
  deliveryMethod: "COLD_CHAIN" | "FACTORY_PICKUP";
  customerName: string;
  customerPhone: string;
  addressText: string;
  postalCode: string;
  hasBackorder: boolean;
  quickReply?: LineQuickReply;
}

function kvRow(
  label: string,
  value: string,
  opts?: { bold?: boolean; color?: string; size?: string; margin?: string }
): Record<string, unknown> {
  const size = opts?.size ?? "sm";
  const weight = opts?.bold ? "bold" : "regular";
  return {
    type: "box",
    layout: "horizontal",
    ...(opts?.margin ? { margin: opts.margin } : {}),
    contents: [
      { type: "text", text: label, size, weight, color: opts?.color ?? "#555555", flex: 5, wrap: true },
      { type: "text", text: value, size, weight, color: opts?.color ?? "#111111", align: "end", flex: 2 },
    ],
  };
}

export function buildJessyStepQuickReply(params: {
  missingFields: MissingDraftField[];
  hasSavedAddress: boolean;
}): LineQuickReply {
  const items: LineQuickReplyItem[] = [];
  const needsAddr =
    params.missingFields.includes("DELIVERY_METHOD") ||
    params.missingFields.includes("ADDRESS") ||
    params.missingFields.includes("POSTAL_CODE");

  if (params.hasSavedAddress && needsAddr) {
    items.push({
      type: "action",
      action: {
        type: "postback",
        label: "📍 ใช้ที่อยู่เดิม",
        displayText: "ใช้ที่อยู่เดิมค่ะ",
        data: "action=jessy_use_saved_addr",
      },
    });
  }
  if (params.missingFields.includes("DELIVERY_METHOD")) {
    items.push(
      {
        type: "action",
        action: {
          type: "postback",
          label: "🚚 ส่งรถเย็น",
          displayText: "จัดส่งรถเย็น",
          data: "action=jessy_set_delivery&method=COLD_CHAIN",
        },
      },
      {
        type: "action",
        action: {
          type: "postback",
          label: "🏪 รับเองหน้าร้าน",
          displayText: "รับเองหน้าร้าน",
          data: "action=jessy_set_delivery&method=FACTORY_PICKUP",
        },
      }
    );
  }
  items.push(
    { type: "action", action: { type: "message", label: "🥩 ดูเมนูเพิ่ม", text: "ดูเมนู" } },
    {
      type: "action",
      action: {
        type: "postback",
        label: "❌ ยกเลิกออเดอร์",
        displayText: "ยกเลิกออเดอร์",
        data: "action=jessy_cancel_draft",
      },
    }
  );
  return { items };
}

export function buildJessyOrderSummaryFlex(params: JessySummaryFlexParams): LineFlexBubble {
  const tierLabel =
    params.pricingTier === "WHOLESALE"
      ? "เรทราคาส่ง"
      : params.pricingTier === "BULK"
        ? "เรทราคายกลัง"
        : "ราคาปลีก";

  const hidePrice = params.hasBackorder;
  const itemRows = params.lines.slice(0, 10).map((l) =>
    kvRow(
      `${l.productName} x${l.quantity}`,
      hidePrice ? "รอสรุปราคา" : formatBaht(l.lineTotalBaht),
      { color: hidePrice ? "#b45309" : "#111111" }
    )
  );
  if (params.lines.length > 10) {
    itemRows.push({ type: "text", text: `...และอีก ${params.lines.length - 10} รายการ`, size: "xs", color: "#666666" });
  }

  const deliveryLine =
    params.deliveryMethod === "FACTORY_PICKUP"
      ? "รับเองหน้าร้าน (ซ.รามอินทรา 57 แยก 8 กทม.)"
      : `ส่งรถเย็น -18°C: ${params.addressText} ${params.postalCode}`;

  const pricingRows: Array<Record<string, unknown>> = hidePrice
    ? [
        kvRow("ยอดชำระสุทธิ", "รอสรุปราคาจากโรงงาน", {
          bold: true,
          color: "#b45309",
          size: "sm",
          margin: "sm",
        }),
      ]
    : [
        kvRow("ค่าสินค้า", formatBaht(params.subtotalBaht), { margin: "sm" }),
        ...(params.discountBaht > 0
          ? [kvRow("ส่วนลด", `-${formatBaht(params.discountBaht)}`, { color: "#15803d" })]
          : []),
        kvRow("ค่าจัดส่ง", params.shippingBaht === 0 ? "ฟรี" : formatBaht(params.shippingBaht)),
        kvRow("ยอดชำระสุทธิ", formatBaht(params.totalBaht), {
          bold: true,
          color: "#b45309",
          size: "md",
          margin: "sm",
        }),
      ];

  const bodyContents: Array<Record<string, unknown>> = [
    {
      type: "text",
      text: hidePrice ? "รายการสินค้า (รอสรุปราคา PO จากโรงงาน)" : `รายการสินค้า (${tierLabel})`,
      weight: "bold",
      size: "xs",
      color: "#b45309",
    },
    ...itemRows,
    { type: "separator", margin: "md" },
    ...pricingRows,
    { type: "separator", margin: "md" },
    { type: "text", text: `ผู้รับ: ${params.customerName} (${params.customerPhone})`, size: "xs", wrap: true, margin: "sm" },
    { type: "text", text: deliveryLine, size: "xs", color: "#555555", wrap: true },
    ...(hidePrice
      ? [{
          type: "text",
          text: "* สินค้าบางรายการต้องรอสรุปใบ PO จากโรงงาน หลังยืนยันแอดมินจะแจ้งราคาจริงพร้อมส่ง QR ให้ชำระเงินค่ะ",
          size: "xs",
          color: "#b45309",
          wrap: true,
          margin: "sm",
        }]
      : []),
  ];

  return {
    type: "flex",
    altText: hidePrice
      ? "น้อง Jessy สรุปรายการสั่งซื้อ (รอสรุปราคาจากโรงงาน)"
      : `น้อง Jessy สรุปรายการสั่งซื้อ ยอดสุทธิ ${formatBaht(params.totalBaht)}`,
    ...(params.quickReply ? { quickReply: params.quickReply } : {}),
    contents: {
      type: "bubble",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#0b0a09",
        contents: [
          { type: "text", text: "น้อง Jessy · STEAKBOSS DC", color: "#d4af37", weight: "bold", size: "xs" },
          { type: "text", text: "ตรวจสอบรายการสั่งซื้อ", color: "#f8f3e8", weight: "bold", size: "lg" },
        ],
      },
      body: { type: "box", layout: "vertical", spacing: "xs", contents: bodyContents },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "button",
            style: "primary",
            color: "#15803d",
            action: {
              type: "postback",
              label: "✅ ยืนยันสั่งซื้อ",
              displayText: "ยืนยันสั่งซื้อ",
              data: "action=jessy_confirm_order",
            },
          },
          {
            type: "button",
            style: "secondary",
            action: {
              type: "postback",
              label: "❌ ยกเลิก / เริ่มใหม่",
              displayText: "ยกเลิกออเดอร์",
              data: "action=jessy_cancel_draft",
            },
          },
        ],
      },
    },
  };
}
