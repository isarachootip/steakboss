import { normalizePhone } from "@/domain/order";
import type {
  LiveDeliveryArgs,
  LiveSavedAddress,
  LiveVoiceItemOp,
} from "@/schemas/live-voice.schema";

export interface LiveVoiceOrderItem {
  productId: string;
  quantity: number;
}

export interface LiveVoiceOrderState {
  items: LiveVoiceOrderItem[];
  deliveryMethod: "COLD_CHAIN" | "FACTORY_PICKUP" | null;
  customerName: string;
  customerPhone: string;
  addressText: string;
  postalCode: string;
  couponCode: string;
  note: string;
}

export type LiveMissingField =
  | "ITEMS"
  | "DELIVERY_METHOD"
  | "CUSTOMER_NAME"
  | "CUSTOMER_PHONE"
  | "ADDRESS"
  | "POSTAL_CODE";

export function createInitialLiveOrderState(params: {
  customerName: string | null;
  customerPhone: string | null;
  savedAddress: LiveSavedAddress | null;
}): LiveVoiceOrderState {
  return {
    items: [],
    deliveryMethod: null,
    customerName: params.customerName || params.savedAddress?.recipientName || "",
    customerPhone: params.customerPhone || "",
    addressText: "",
    postalCode: "",
    couponCode: "",
    note: "",
  };
}

export function applyLiveItemOps(
  current: LiveVoiceOrderItem[],
  ops: LiveVoiceItemOp[],
  validIds: Set<string>
): LiveVoiceOrderItem[] {
  const map = new Map<string, number>();
  for (const item of current) {
    if (validIds.has(item.productId) && item.quantity > 0) map.set(item.productId, item.quantity);
  }
  for (const op of ops) {
    if (!validIds.has(op.productId)) continue;
    if (op.action === "REMOVE" || (op.action === "SET" && op.quantity <= 0)) {
      map.delete(op.productId);
      continue;
    }
    const qty = Math.min(500, Math.max(1, Math.trunc(op.quantity)));
    map.set(op.productId, op.action === "SET" ? qty : Math.min(500, (map.get(op.productId) ?? 0) + qty));
  }
  return Array.from(map.entries()).map(([productId, quantity]) => ({ productId, quantity }));
}

export function applyLiveDeliveryDetails(
  current: LiveVoiceOrderState,
  args: LiveDeliveryArgs,
  savedAddress: LiveSavedAddress | null
): LiveVoiceOrderState {
  const next: LiveVoiceOrderState = { ...current };
  if (args.useSavedAddress && savedAddress) {
    next.deliveryMethod = "COLD_CHAIN";
    next.customerName = savedAddress.recipientName;
    next.customerPhone = normalizePhone(savedAddress.phone);
    next.addressText = savedAddress.addressLine;
    next.postalCode = savedAddress.postalCode;
  }
  if (args.deliveryMethod) next.deliveryMethod = args.deliveryMethod;
  if (args.customerName?.trim()) next.customerName = args.customerName.trim();
  if (args.customerPhone?.trim()) {
    const phone = normalizePhone(args.customerPhone);
    if (phone.length >= 9) next.customerPhone = phone;
  }
  if (args.addressText?.trim()) next.addressText = args.addressText.trim();
  if (args.postalCode?.trim() && /^\d{5}$/.test(args.postalCode.trim())) {
    next.postalCode = args.postalCode.trim();
  }
  if (args.couponCode !== undefined) next.couponCode = args.couponCode.trim().toUpperCase();
  if (args.note !== undefined) next.note = args.note.trim();
  return next;
}

export function getMissingLiveOrderFields(state: LiveVoiceOrderState): LiveMissingField[] {
  const missing: LiveMissingField[] = [];
  if (state.items.length === 0) missing.push("ITEMS");
  if (!state.deliveryMethod) missing.push("DELIVERY_METHOD");
  if (!state.customerName.trim()) missing.push("CUSTOMER_NAME");
  if (normalizePhone(state.customerPhone).length < 9) missing.push("CUSTOMER_PHONE");
  if (state.deliveryMethod === "COLD_CHAIN") {
    if (!state.addressText.trim()) missing.push("ADDRESS");
    if (!/^\d{5}$/.test(state.postalCode.trim())) missing.push("POSTAL_CODE");
  }
  return missing;
}
