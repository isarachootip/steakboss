import type { LineFlexBubble } from "./line-flex";

export interface AutoPoFlexLineItem {
  sku: string;
  name: string;
  qty: number;
}

export function buildAutoPoStaffFlexMessage(params: {
  poNo: string;
  orderNo: string;
  customerName: string;
  customerPhone: string;
  totalBaht: number;
  items: readonly AutoPoFlexLineItem[];
  approveUrl: string;
  ordersUrl: string;
  mode?: "PENDING_APPROVAL" | "OPEN_AFTER_PAID";
}): LineFlexBubble {
  const isPaidOpen = params.mode === "OPEN_AFTER_PAID";
  const shown = params.items.slice(0, 8);
  const overflow = Math.max(0, params.items.length - shown.length);

  const itemRows: Array<Record<string, unknown>> = shown.map((item) => ({
    type: "box",
    layout: "horizontal",
    contents: [
      { type: "text", text: `• ${item.sku} ${item.name}`, size: "xs", color: "#333333", flex: 4, wrap: true },
      { type: "text", text: `ขาด ${item.qty}`, size: "xs", color: "#b45309", weight: "bold", align: "end", flex: 1 },
    ],
  }));

  if (overflow > 0) {
    itemRows.push({ type: "text", text: `... และอีก ${overflow} รายการ`, size: "xxs", color: "#666666" });
  }

  return {
    type: "flex",
    altText: isPaidOpen
      ? `[Auto-PO ชำระแล้ว] ${params.poNo} (ออเดอร์ ${params.orderNo}) พร้อมสั่งโรงงาน — คุณ${params.customerName}`
      : `[Auto-PO] ${params.poNo} (ออเดอร์ ${params.orderNo}) รอแอดมินอนุมัติ — คุณ${params.customerName}`,
    contents: {
      type: "bubble",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: isPaidOpen ? "#065f46" : "#4a044e",
        contents: [
          {
            type: "text",
            text: isPaidOpen ? "AUTO-PO สั่งผลิต (ลูกค้าชำระเงินแล้ว)" : "AUTO-PO รออนุมัติสั่งซื้อ",
            color: isPaidOpen ? "#a7f3d0" : "#f5d0fe",
            weight: "bold",
            size: "xs",
          },
          { type: "text", text: params.poNo, color: "#ffffff", weight: "bold", size: "lg" },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          { type: "text", text: `ออเดอร์: ${params.orderNo}`, weight: "bold", size: "sm" },
          { type: "text", text: `ลูกค้า: คุณ${params.customerName} (${params.customerPhone})`, size: "xs", color: "#444444", wrap: true },
          { type: "text", text: `ยอดออเดอร์: ฿${params.totalBaht.toLocaleString("th-TH")}`, size: "xs", color: "#444444" },
          { type: "separator", margin: "sm" },
          { type: "text", text: "รายการสินค้าที่ขาดสต็อก:", weight: "bold", size: "xs", color: isPaidOpen ? "#047857" : "#86198f" },
          ...itemRows,
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "xs",
        contents: [
          {
            type: "button",
            style: "primary",
            color: isPaidOpen ? "#059669" : "#86198f",
            height: "sm",
            action: {
              type: "uri",
              label: isPaidOpen ? "เปิดใบ PO เพื่อสั่งโรงงาน / รับเข้า" : "ตรวจสอบและอนุมัติ PO",
              uri: params.approveUrl,
            },
          },
          {
            type: "button",
            style: "secondary",
            height: "sm",
            action: { type: "uri", label: "ดูออเดอร์ลูกค้า", uri: params.ordersUrl },
          },
        ],
      },
    },
  };
}

export function buildAutoPoGrnReadyFlexMessage(params: {
  receiptNo: string;
  poNo: string;
  orderNo: string;
  customerName: string;
  orderStatusLabel: string;
  isPaid: boolean;
  ordersUrl: string;
}): LineFlexBubble {
  return {
    type: "flex",
    altText: `[GRN พร้อมแพ็ค] สินค้าสำหรับออเดอร์ ${params.orderNo} เข้าคลังแล้ว (${params.receiptNo})`,
    contents: {
      type: "bubble",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#064e3b",
        contents: [
          { type: "text", text: "สินค้า AUTO-PO เข้าคลังแล้ว", color: "#a7f3d0", weight: "bold", size: "xs" },
          {
            type: "text",
            text: params.isPaid ? "พร้อมแพ็คจัดส่งทันที" : "สต็อกครบแล้ว (รอลูกค้าชำระเงิน)",
            color: "#ffffff",
            weight: "bold",
            size: "md",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "xs",
        contents: [
          { type: "text", text: `ออเดอร์: ${params.orderNo}`, weight: "bold", size: "sm" },
          { type: "text", text: `ลูกค้า: คุณ${params.customerName}`, size: "xs", color: "#444444" },
          { type: "text", text: `สถานะออเดอร์: ${params.orderStatusLabel}`, size: "xs", color: "#047857", weight: "bold" },
          { type: "text", text: `ใบรับเข้า: ${params.receiptNo} (${params.poNo})`, size: "xxs", color: "#666666" },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "button",
            style: "primary",
            color: "#059669",
            height: "sm",
            action: { type: "uri", label: "เปิดหน้าจัดการออเดอร์เพื่อแพ็ค", uri: params.ordersUrl },
          },
        ],
      },
    },
  };
}
