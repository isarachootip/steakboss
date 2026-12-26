import type { FunctionCall } from "@google/genai";
import { searchAiCatalog } from "@/domain/ai-catalog-context";
import type { VoiceOrderSubmitSource } from "@/domain/jessy-live-confirmation";
import {
  applyLiveDeliveryDetails,
  applyLiveItemOps,
  getMissingLiveOrderFields,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import { searchVoiceKm } from "@/domain/voice-km-search";
import { getAllVoiceOrderableCatalog } from "@/domain/voice-menu-mask";
import {
  liveDeliveryArgsSchema,
  liveSearchCatalogArgsSchema,
  liveSubmitOrderArgsSchema,
  liveUpdateCartArgsSchema,
  type LiveVoiceSessionResponse,
} from "@/schemas/live-voice.schema";
import { liveSearchVoiceKmArgsSchema } from "@/schemas/voice-km.schema";
import {
  fetchLiveOrderQuote,
  submitLiveVoiceOrder,
  type LiveCreatedOrder,
  type LiveQuoteSnapshot,
} from "./jessy-live-order-api";
import type { SubmitOrderUnifiedResult } from "./jessy-live-runner-types";

export { fetchLiveOrderQuote, submitLiveVoiceOrder, type LiveCreatedOrder, type LiveQuoteSnapshot };

export async function executeJessyLiveToolCall(params: {
  call: FunctionCall;
  sessionMeta: LiveVoiceSessionResponse;
  currentState: LiveVoiceOrderState;
  isOrderSubmitting?: () => boolean;
  getCreatedOrder?: () => LiveCreatedOrder | null;
  submitOrderUnified?: (source: VoiceOrderSubmitSource) => Promise<SubmitOrderUnifiedResult>;
  onStateChange: (next: LiveVoiceOrderState, quote: LiveQuoteSnapshot | null) => void;
  onOrderSubmittingChange?: (submitting: boolean) => void;
  onOrderCreated: (order: LiveCreatedOrder) => void;
}): Promise<Record<string, unknown>> {
  const { call, sessionMeta, currentState } = params;

  if (call.name === "search_catalog") {
    const parsed = liveSearchCatalogArgsSchema.safeParse(call.args);
    if (!parsed.success) return { ok: false, error: "คำค้นหาเมนูไม่ถูกต้อง" };
    const primaryMatches = searchAiCatalog(
      sessionMeta.catalog,
      parsed.data.query,
      parsed.data.category,
      12
    );
    const useFallback = primaryMatches.length === 0 && (sessionMeta.fallbackCatalog?.length ?? 0) > 0;
    const matches = useFallback
      ? searchAiCatalog(sessionMeta.fallbackCatalog ?? [], parsed.data.query, parsed.data.category, 12)
      : primaryMatches;
    return {
      ok: true,
      query: parsed.data.query,
      totalMatches: matches.length,
      usedFallback: useFallback,
      matches,
    };
  }

  if (call.name === "search_voice_km") {
    const parsed = liveSearchVoiceKmArgsSchema.safeParse(call.args);
    if (!parsed.success) return { ok: false, error: "คำค้นหาข้อมูลร้านไม่ถูกต้อง" };
    const matches = searchVoiceKm(sessionMeta.kmEntries ?? [], parsed.data.query, parsed.data.category, 4);
    return {
      ok: true,
      query: parsed.data.query,
      totalMatches: matches.length,
      matches: matches.map((m) => ({
        category: m.category,
        question: m.question,
        spokenAnswer: m.spokenAnswer,
      })),
    };
  }

  const orderableCatalog = getAllVoiceOrderableCatalog(sessionMeta);
  const validIds = new Set(orderableCatalog.map((c) => c.id));
  const nameMap = new Map(orderableCatalog.map((c) => [c.id, c.voiceName?.trim() || c.name]));

  if (call.name === "update_cart_items") {
    const parsed = liveUpdateCartArgsSchema.safeParse(call.args);
    if (!parsed.success) return { ok: false, error: "รายการสินค้าไม่ถูกต้อง" };
    const nextItems = applyLiveItemOps(currentState.items, parsed.data.itemOps, validIds);
    const nextState: LiveVoiceOrderState = { ...currentState, items: nextItems };
    const quote = await fetchLiveOrderQuote(nextState);
    params.onStateChange(nextState, quote);
    return {
      ok: true,
      items: nextItems.map((i) => ({ productId: i.productId, name: nameMap.get(i.productId), quantity: i.quantity })),
      quote: quote
        ? {
            pricingTier: quote.pricingTier,
            subtotalBaht: Math.round(quote.subtotalBaht),
            shippingBaht: quote.shippingBaht !== null ? Math.round(quote.shippingBaht) : null,
            totalBaht: quote.totalBaht !== null ? Math.round(quote.totalBaht) : null,
            packsToWholesale: quote.packsToWholesale,
          }
        : null,
      missingFields: getMissingLiveOrderFields(nextState),
    };
  }

  if (call.name === "set_delivery_details") {
    const parsed = liveDeliveryArgsSchema.safeParse(call.args);
    if (!parsed.success) return { ok: false, error: "ข้อมูลจัดส่งไม่ถูกต้อง" };
    const nextState = applyLiveDeliveryDetails(currentState, parsed.data, sessionMeta.savedAddress);
    const quote = await fetchLiveOrderQuote(nextState);
    params.onStateChange(nextState, quote);
    return {
      ok: true,
      deliveryMethod: nextState.deliveryMethod, customerName: nextState.customerName,
      customerPhone: nextState.customerPhone, addressText: nextState.addressText,
      postalCode: nextState.postalCode,
      quote: quote
        ? {
            subtotalBaht: Math.round(quote.subtotalBaht),
            shippingBaht: quote.shippingBaht !== null ? Math.round(quote.shippingBaht) : null,
            totalBaht: quote.totalBaht !== null ? Math.round(quote.totalBaht) : null,
          }
        : null,
      missingFields: getMissingLiveOrderFields(nextState),
    };
  }

  if (call.name === "submit_confirmed_order") {
    const parsed = liveSubmitOrderArgsSchema.safeParse(call.args);
    if (!parsed.success || !parsed.data.confirmedByCustomer) {
      return { ok: false, error: "ต้องให้ลูกค้ายืนยันก่อนส่งคำสั่งซื้อ" };
    }
    if (params.submitOrderUnified) {
      const outcome = await params.submitOrderUnified("TOOL");
      if (outcome.status === "CREATED") {
        return {
          ok: true,
          orderNo: outcome.order.orderNo,
          totalBaht: Math.round(outcome.order.totalBaht),
          status: outcome.order.status,
          note: "สร้างออเดอร์จริงและส่ง QR พร้อมเพย์ให้เรียบร้อยแล้ว แจ้งเลขคำสั่งซื้อและชวนลูกค้ากดปุ่มเปิด QR พร้อมเพย์ด้านบนได้เลย",
        };
      }
      if (outcome.status === "IN_PROGRESS") {
        return { ok: true, inProgress: true, note: "กำลังสร้างออเดอร์อยู่แล้วค่ะ กรุณารอสักครู่" };
      }
      if (outcome.status === "NEEDS_INFO") {
        return {
          ok: false,
          error: outcome.error,
          missingFields: outcome.missingFields,
          note: "เปิดฟอร์มกรอกข้อมูลที่ขาดให้ลูกค้าด้านบนแล้ว แจ้งลูกค้าสั้นๆ ให้กรอกหรือบอกข้อมูลที่ขาดได้เลยค่ะ",
        };
      }
      return { ok: false, error: outcome.error };
    }
    const existing = params.getCreatedOrder?.();
    if (existing) {
      return {
        ok: true, orderNo: existing.orderNo, totalBaht: Math.round(existing.totalBaht), status: existing.status,
        note: "สร้างออเดอร์นี้เรียบร้อยแล้ว แจ้งเลขคำสั่งซื้อและชวนลูกค้ากดปุ่มเปิด QR พร้อมเพย์ด้านบนได้เลย",
      };
    }
    if (params.isOrderSubmitting?.()) {
      return { ok: true, inProgress: true, note: "กำลังสร้างออเดอร์อยู่แล้วค่ะ กรุณารอสักครู่" };
    }
    params.onOrderSubmittingChange?.(true);
    try {
      const submitted = await submitLiveVoiceOrder({ state: currentState, channel: sessionMeta.channel });
      if (!submitted.ok) return { ok: false, error: submitted.error };
      params.onOrderCreated(submitted.order);
      return {
        ok: true, orderNo: submitted.order.orderNo, totalBaht: Math.round(submitted.order.totalBaht),
        status: submitted.order.status,
        note: "สร้างออเดอร์จริงและส่ง QR พร้อมเพย์ให้เรียบร้อยแล้ว แจ้งเลขคำสั่งซื้อและชวนลูกค้ากดปุ่มเปิด QR พร้อมเพย์ด้านบนได้เลย",
      };
    } finally {
      params.onOrderSubmittingChange?.(false);
    }
  }

  return { ok: false, error: `Unknown tool ${call.name ?? ""}` };
}
