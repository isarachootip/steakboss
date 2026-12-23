import { formatCatalogForAiPrompt } from "@/domain/ai-catalog-context";
import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import type { SavedCustomerAddress } from "@/domain/jessy-order-draft";
import {
  jessyAiDecisionSchema,
  type JessyAiDecision,
  type JessyOrderDraft,
} from "@/schemas/jessy-order.schema";
import {
  recordServerAiUsage,
  type ServerAiUsageContext,
} from "../ai-usage-recorder.service";
import { postGeminiGenerateContent } from "./gemini-rest-fetch";

export interface JessyCatalogItemForAi {
  id: string;
  name: string;
  categoryName: string;
  weightGrams?: number;
  priceBaht: number;
  wholesalePriceBaht: number;
  bulkPriceBaht?: number | null;
  bulkMinQty?: number;
  activePromoPriceBaht?: number | null;
  availableStock?: number;
}

export interface JessyHistoryTurn {
  sender: string;
  content: string;
}

function stripJsonFence(raw: string): string {
  return raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
}

export async function extractJessyOrderIntentWithGemini(params: {
  text: string;
  draft: JessyOrderDraft | null;
  catalog: JessyCatalogItemForAi[];
  activePromotionsSummary?: string;
  recentMessages: JessyHistoryTurn[];
  savedAddress?: SavedCustomerAddress | null;
  wholesaleMinPacks: number;
  fetchFn?: typeof fetch;
  apiKey?: string;
  model?: string;
  usageCtx?: ServerAiUsageContext;
}): Promise<JessyAiDecision | null> {
  const apiKey = (params.apiKey ?? process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey) return null;

  const model = (params.model ?? process.env.GEMINI_MODEL ?? "").trim() || "gemini-flash-latest";
  const catalogLines = formatCatalogForAiPrompt(params.catalog);

  const historyLines = params.recentMessages
    .slice(-6)
    .map((m) => `${m.sender}: ${m.content}`)
    .join("\n");

  const savedAddrText = params.savedAddress
    ? `${params.savedAddress.recipientName}, ${params.savedAddress.phone}, ${params.savedAddress.addressLine} ${params.savedAddress.postalCode}`
    : "ไม่มี";

  const systemPrompt = `คุณคือ "น้อง Jessy" พนักงานรับออเดอร์ร้าน SteakBoss (สเต๊กแช่แข็งจัดส่งรถเย็น) พูดภาษาไทยสุภาพ น่ารัก ลงท้าย "ค่ะ/นะคะ"
งานของคุณคือวิเคราะห์ข้อความล่าสุดของลูกค้า แล้วส่งคืน JSON ล้วนตามโครงสร้างนี้เท่านั้น:
{
  "intent": "ORDER_UPDATE" | "CONFIRM_ORDER" | "CANCEL_DRAFT" | "ASK_QUESTION" | "HANDOFF" | "NOT_ORDER",
  "itemOps": [{"action":"ADD"|"SET"|"REMOVE","productId":"<id จาก catalog>","quantity":1}],
  "deliveryMethod": "COLD_CHAIN" | "FACTORY_PICKUP" | null,
  "useSavedAddress": boolean,
  "customerName": string | null,
  "customerPhone": string | null,
  "addressText": string | null,
  "postalCode": string | null,
  "couponCode": string | null,
  "note": string | null,
  "assistantMessage": "คำตอบสั้นๆ ของน้อง Jessy เมื่อลูกค้ายังไม่ได้ระบุเมนูชัด เช่น ขอสั่งซื้อสเต๊ก ให้แนะนำแคมเปญโปรโมชันปัจจุบันและเมนูโปรก่อนเป็นลำดับแรก 3-4 อย่างแล้วถามจำนวน"
}
กติกาสำคัญ:
1. ใช้ productId จาก Catalog ด้านล่างเท่านั้น ห้ามเดาหรือสร้าง productId ใหม่
2. ถ้าลูกค้าพูดกว้างๆ เช่น "ขอสั่งซื้อสเต๊ก" หรือ "มีเมนูอะไรแนะนำ" โดยไม่ระบุรายการ ให้ intent="ORDER_UPDATE", itemOps=[], และเขียน assistantMessage แนะนำแคมเปญโปรโมชันปัจจุบันและเมนูโปรก่อนเป็นลำดับแรก (ระบุชื่อแคมเปญและราคาโปรจำนวนเต็มบาท) แล้วถามว่าอยากรับตัวไหนกี่ซอง
3. ถ้าลูกค้าสั่งซื้อและมี Draft stage="AWAITING_CONFIRM" แล้วตอบยืนยัน/ตกลง/สั่งเลย -> intent="CONFIRM_ORDER"
4. ถ้าลูกค้าบอกยกเลิก/ล้างตะกร้า -> intent="CANCEL_DRAFT"
5. ถ้าลูกค้าแค่ถามทั่วไป (ค่าส่ง, วิธีปรุง, ติดตามพัสดุ) และไม่มี Draft ค้าง -> intent="NOT_ORDER"
6. ถ้าลูกค้าขอคุยแอดมิน/เคลม -> intent="HANDOFF"
7. ห้ามคำนวณราคารวมเอง ระบบจะคำนวณจากฐานข้อมูลให้ (คละครบ ${params.wholesaleMinPacks} แพ็คได้ราคาส่ง)`;

  const promoBlock = params.activePromotionsSummary?.trim()
    ? `=== แคมเปญโปรโมชันที่กำลังใช้งานตอนนี้ (ลำดับความสำคัญสูงสุด — แนะนำก่อนเป็นลำดับแรก) ===\n${params.activePromotionsSummary.trim()}\n\n`
    : "";

  const userPayload = `${promoBlock}=== Catalog ===
${catalogLines}

=== Draft ปัจจุบัน ===
${params.draft ? JSON.stringify(params.draft) : "ยังไม่มี"}

=== ที่อยู่เดิมของลูกค้า ===
${savedAddrText}

=== ประวัติแชทล่าสุด ===
${historyLines || "ยังไม่มี"}

=== ข้อความล่าสุดของลูกค้า ===
${params.text}`;

  try {
    const result = await postGeminiGenerateContent({
      apiKey,
      primaryModel: model,
      fetchFn: params.fetchFn,
      body: {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPayload }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 500,
          responseMimeType: "application/json",
        },
      },
    });
    if (!result) return null;

    const counts = extractGeminiUsageMetadata(result.json.usageMetadata);
    if (counts) {
      await recordServerAiUsage({
        category: "CHAT",
        feature: "CHAT_JESSY_ORDER",
        channel: params.usageCtx?.channel ?? "LINE",
        model: result.modelUsed,
        counts,
        userId: params.usageCtx?.userId,
        threadId: params.usageCtx?.threadId,
        customerName: params.usageCtx?.customerName,
        latencyMs: result.latencyMs,
      });
    }
    const rawText = result.json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    if (!rawText.trim()) return null;

    const parsed = JSON.parse(stripJsonFence(rawText)) as unknown;
    const validated = jessyAiDecisionSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}
