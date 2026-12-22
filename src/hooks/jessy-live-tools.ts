import type { FunctionCall } from "@google/genai";
import { searchAiCatalog } from "@/domain/ai-catalog-context";
import { LIVE_TOOL_TIMEOUT_MS } from "@/domain/gemini-resilience";
import {
  applyLiveDeliveryDetails,
  applyLiveItemOps,
  getMissingLiveOrderFields,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";
import {
  liveDeliveryArgsSchema,
  liveSearchCatalogArgsSchema,
  liveSubmitOrderArgsSchema,
  liveUpdateCartArgsSchema,
  type LiveVoiceSessionResponse,
} from "@/schemas/live-voice.schema";

export interface LiveQuoteSnapshot {
  hasBackorder: boolean;
  pricingTier: string;
  totalPacks: number;
  packsToWholesale: number;
  subtotalBaht: number;
  discountBaht: number;
  shippingBaht: number | null;
  totalBaht: number | null;
  lines: Array<{
    productId: string;
    quantity: number;
    unitPriceBaht: number;
    lineTotalBaht: number;
  }>;
}

export interface LiveCreatedOrder {
  orderNo: string;
  totalBaht: number;
  status: string;
}

function buildTimeoutSignal(): AbortSignal | undefined {
  return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(LIVE_TOOL_TIMEOUT_MS)
    : undefined;
}

export async function fetchLiveOrderQuote(
  state: LiveVoiceOrderState
): Promise<LiveQuoteSnapshot | null> {
  if (state.items.length === 0) return null;
  try {
    const signal = buildTimeoutSignal();
    const res = await fetch("/api/store/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: state.items,
        deliveryMethod: state.deliveryMethod ?? "FACTORY_PICKUP",
        postalCode: state.deliveryMethod === "COLD_CHAIN" ? state.postalCode : "",
        paymentMethod: "PROMPTPAY",
        couponCode: state.couponCode,
      }),
      ...(signal ? { signal } : {}),
    });
    if (!res.ok) return null;
    return (await res.json()) as LiveQuoteSnapshot;
  } catch {
    return null;
  }
}

export async function submitLiveVoiceOrder(params: {
  state: LiveVoiceOrderState;
  channel: "LINE" | "WEB";
}): Promise<{ ok: true; order: LiveCreatedOrder } | { ok: false; error: string }> {
  const missing = getMissingLiveOrderFields(params.state);
  if (missing.length > 0 || !params.state.deliveryMethod) {
    return { ok: false, error: `ข้อมูลยังไม่ครบ: ${missing.join(", ")}` };
  }

  try {
    const signal = buildTimeoutSignal();
    const res = await fetch("/api/store/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: params.state.items,
        customerName: params.state.customerName,
        customerPhone: params.state.customerPhone,
        customerEmail: "",
        deliveryMethod: params.state.deliveryMethod,
        postalCode: params.state.deliveryMethod === "COLD_CHAIN" ? params.state.postalCode : "",
        addressText: params.state.deliveryMethod === "COLD_CHAIN" ? params.state.addressText : "",
        paymentMethod: "PROMPTPAY",
        couponCode: params.state.couponCode,
        note: params.state.note || "สั่งผ่านห้องคุยเสียงสดน้อง Jessy",
        channel: params.channel,
      }),
      ...(signal ? { signal } : {}),
    });
    const json = (await res.json().catch(() => ({}))) as { order?: LiveCreatedOrder; error?: string };
    if (!res.ok || !json.order) {
      return { ok: false, error: json.error || "สร้างคำสั่งซื้อไม่สำเร็จ" };
    }
    return { ok: true, order: json.order };
  } catch {
    return { ok: false, error: "การเชื่อมต่อขัดข้องชั่วคราว กรุณาลองยืนยันอีกครั้งค่ะ" };
  }
}

export async function executeJessyLiveToolCall(params: {
  call: FunctionCall;
  sessionMeta: LiveVoiceSessionResponse;
  currentState: LiveVoiceOrderState;
  isOrderSubmitting?: () => boolean;
  getCreatedOrder?: () => LiveCreatedOrder | null;
  onStateChange: (next: LiveVoiceOrderState, quote: LiveQuoteSnapshot | null) => void;
  onOrderSubmittingChange?: (submitting: boolean) => void;
  onOrderCreated: (order: LiveCreatedOrder) => void;
}): Promise<Record<string, unknown>> {
  const { call, sessionMeta, currentState } = params;
  if (call.name === "search_catalog") {
    const parsed = liveSearchCatalogArgsSchema.safeParse(call.args);
    if (!parsed.success) return { ok: false, error: "คำค้นหาเมนูไม่ถูกต้อง" };
    const matches = searchAiCatalog(sessionMeta.catalog, parsed.data.query, parsed.data.category, 12);
    return { ok: true, query: parsed.data.query, totalMatches: matches.length, matches };
  }

  const validIds = new Set(sessionMeta.catalog.map((c) => c.id));
  const nameMap = new Map(sessionMeta.catalog.map((c) => [c.id, c.name]));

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
