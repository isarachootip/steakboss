import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

export const MAX_LIVE_AUTO_RECOVERY_ATTEMPTS = 2;

export function buildLiveOrderResumePrompt(
  state: LiveVoiceOrderState,
  catalog: LiveCatalogItem[]
): string {
  const byId = new Map(catalog.map((item) => [item.id, item]));

  const itemSummary =
    state.items.length > 0
      ? state.items
          .map((item) => {
            const product = byId.get(item.productId);
            const label = product ? product.name : item.productId;
            return `- ${label} (${item.productId}) จำนวน ${item.quantity} แพ็ค`;
          })
          .join("\n")
      : "ยังไม่มีสินค้าในตะกร้า";

  const deliveryParts: string[] = [];
  if (state.deliveryMethod === "COLD_CHAIN") {
    deliveryParts.push("วิธีรับสินค้า: ส่งรถเย็น");
  } else if (state.deliveryMethod === "FACTORY_PICKUP") {
    deliveryParts.push("วิธีรับสินค้า: รับเองหน้าร้าน");
  }
  if (state.customerName) deliveryParts.push(`ชื่อผู้รับ: ${state.customerName}`);
  if (state.customerPhone) deliveryParts.push(`เบอร์โทร: ${state.customerPhone}`);
  if (state.addressText) deliveryParts.push(`ที่อยู่: ${state.addressText}`);
  if (state.postalCode) deliveryParts.push(`รหัสไปรษณีย์: ${state.postalCode}`);
  if (state.couponCode) deliveryParts.push(`โค้ดส่วนลด: ${state.couponCode}`);
  if (state.note) deliveryParts.push(`หมายเหตุ: ${state.note}`);

  const deliveryLine =
    deliveryParts.length > 0 ? deliveryParts.join(" | ") : "ยังไม่ได้ระบุข้อมูลจัดส่ง";

  return [
    "ระบบเพิ่งเชื่อมต่อสายใหม่ให้ลูกค้าหลังสัญญาณเสียงสะดุด (อย่าทักทายเริ่มใหม่ทั้งหมด ให้พูดต่อจากเดิมสั้นๆ เป็นธรรมชาติ)",
    `สถานะตะกร้าปัจจุบัน:\n${itemSummary}`,
    `ข้อมูลจัดส่งปัจจุบัน: ${deliveryLine}`,
    "พูดสั้นๆ ขออภัยที่เสียงสะดุดสักครู่ แล้วทวนรายการในตะกร้าแบบกระชับหรือถามลูกค้าต่อได้เลยค่ะ",
  ].join("\n");
}
