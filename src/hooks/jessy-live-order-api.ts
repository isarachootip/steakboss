import { LIVE_TOOL_TIMEOUT_MS } from "@/domain/gemini-resilience";
import {
  getMissingLiveOrderFields,
  type LiveVoiceOrderState,
} from "@/domain/jessy-live-config";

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
