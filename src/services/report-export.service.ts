import { db } from "@/lib/db";
import { ORDER_STATUS_LABELS, isOrderStatus } from "@/domain/order";

function csvCell(v: unknown): string {
  return `"${String(v ?? "").replace(/"/g, '""')}"`;
}

export async function exportOrdersCsv(dcId?: string): Promise<string> {
  const orders = await db.order.findMany({
    where: dcId ? { dcId } : undefined,
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });
  const header = [
    "เลขคำสั่งซื้อ",
    "วันที่",
    "ช่องทาง",
    "ลูกค้า",
    "เบอร์โทร",
    "วิธีจัดส่ง",
    "ที่อยู่",
    "รหัสไปรษณีย์",
    "รายการสินค้า",
    "ยอดสินค้า",
    "ส่วนลด",
    "ค่าส่ง",
    "ค่าCOD",
    "ยอดสุทธิ",
    "ชำระเงิน",
    "สถานะ",
    "ขนส่ง",
    "เลขพัสดุ",
  ];

  const rows = orders.map((o) => [
    o.orderNo,
    o.createdAt.toISOString(),
    o.channel,
    o.customerName,
    o.customerPhone,
    o.deliveryMethod,
    o.addressText,
    o.postalCode,
    o.items.map((i) => `${i.productName} x${i.quantity}`).join("; "),
    o.subtotalBaht,
    o.discountBaht,
    o.shippingBaht,
    o.codFeeBaht,
    o.totalBaht,
    o.paymentMethod,
    isOrderStatus(o.status) ? ORDER_STATUS_LABELS[o.status] : o.status,
    o.carrier,
    o.trackingNo,
  ]);

  return "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
}
