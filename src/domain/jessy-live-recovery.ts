import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

export const MAX_LIVE_AUTO_RECOVERY_ATTEMPTS = 4;
export const PROACTIVE_ROLLOVER_AGE_MS = 120_000; // 2 minutes (before ~3-min native-audio drift)
export const PROACTIVE_ROLLOVER_PROMPT_TOKENS = 15_000; // well before 24k compression cliff

export function shouldTriggerProactiveRollover(params: {
  socketAgeMs: number;
  lastPromptTokens: number;
}): boolean {
  return (
    params.socketAgeMs >= PROACTIVE_ROLLOVER_AGE_MS ||
    params.lastPromptTokens >= PROACTIVE_ROLLOVER_PROMPT_TOKENS
  );
}

function buildStateSummaryBlock(
  state: LiveVoiceOrderState,
  catalog: LiveCatalogItem[],
  recentTranscript?: LiveTranscriptItem[]
): { itemSummary: string; deliveryLine: string; recentLine: string } {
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

  const recentTurns = (recentTranscript ?? [])
    .filter((m) => m.speaker === "USER" || m.speaker === "JESSY")
    .slice(-4)
    .map((m) => `${m.speaker === "USER" ? "ลูกค้า" : "น้อง Jessy"}: ${m.text.slice(0, 140)}`);
  const recentLine = recentTurns.length > 0 ? recentTurns.join("\n") : "";

  return { itemSummary, deliveryLine, recentLine };
}

export function buildLiveOrderResumePrompt(
  state: LiveVoiceOrderState,
  catalog: LiveCatalogItem[],
  recentTranscript?: LiveTranscriptItem[]
): string {
  const { itemSummary, deliveryLine, recentLine } = buildStateSummaryBlock(
    state,
    catalog,
    recentTranscript
  );
  return [
    "ระบบเพิ่งเชื่อมต่อสายใหม่ให้ลูกค้าหลังสัญญาณเสียงสะดุด (อย่าทักทายเริ่มใหม่ทั้งหมด ให้พูดต่อจากเดิมสั้นๆ เป็นธรรมชาติ)",
    `สถานะตะกร้าปัจจุบัน:\n${itemSummary}`,
    `ข้อมูลจัดส่งปัจจุบัน: ${deliveryLine}`,
    ...(recentLine ? [`บทสนทนาล่าสุด:\n${recentLine}`] : []),
    "พูดสั้นๆ ขออภัยที่เสียงสะดุดสักครู่ แล้วทวนรายการในตะกร้าแบบกระชับหรือถามลูกค้าต่อได้เลยค่ะ",
  ].join("\n");
}

export function buildLiveSilentHandoffPrompt(
  state: LiveVoiceOrderState,
  catalog: LiveCatalogItem[],
  recentTranscript?: LiveTranscriptItem[]
): string {
  const { itemSummary, deliveryLine, recentLine } = buildStateSummaryBlock(
    state,
    catalog,
    recentTranscript
  );
  return [
    "นี่คือข้อมูลบริบทเดิมของลูกค้าที่คุยค้างไว้ (อย่าทักทายซ้ำและอย่าขอโทษ ให้รอฟังคำพูดหรือข้อความถัดไปของลูกค้าแล้วคุยต่อจากเดิมทันที)",
    `สถานะตะกร้าปัจจุบัน:\n${itemSummary}`,
    `ข้อมูลจัดส่งปัจจุบัน: ${deliveryLine}`,
    ...(recentLine ? [`บทสนทนาล่าสุด:\n${recentLine}`] : []),
  ].join("\n");
}
