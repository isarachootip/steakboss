import { normalizePhone } from "@/domain/order";
import {
  jessyOrderDraftSchema,
  type JessyAiDecision,
  type JessyDraftItem,
  type JessyDraftStage,
  type JessyItemOp,
  type JessyOrderDraft,
} from "@/schemas/jessy-order.schema";
import {
  extractDeterministicDecision,
  isExplicitOrderIntentText,
  type CatalogMatchItem,
  type SavedCustomerAddress,
} from "./jessy-order-parser";

export {
  extractDeterministicDecision,
  isExplicitOrderIntentText,
  type CatalogMatchItem,
  type SavedCustomerAddress,
};

export const JESSY_DRAFT_TTL_MS = 2 * 60 * 60 * 1000;

export type MissingDraftField =
  | "ITEMS"
  | "DELIVERY_METHOD"
  | "CUSTOMER_NAME"
  | "CUSTOMER_PHONE"
  | "ADDRESS"
  | "POSTAL_CODE";

export function createEmptyJessyDraft(now: Date = new Date()): JessyOrderDraft {
  return {
    stage: "BROWSING",
    items: [],
    deliveryMethod: null,
    customerName: null,
    customerPhone: null,
    addressText: null,
    postalCode: null,
    couponCode: "",
    note: "",
    updatedAt: now.toISOString(),
  };
}

export function parseJessyDraft(
  rawJson: string | null | undefined,
  now: Date = new Date()
): JessyOrderDraft | null {
  if (!rawJson?.trim()) return null;
  try {
    const parsed = jessyOrderDraftSchema.safeParse(JSON.parse(rawJson));
    if (!parsed.success) return null;
    const updatedMs = Date.parse(parsed.data.updatedAt);
    if (!Number.isFinite(updatedMs) || now.getTime() - updatedMs > JESSY_DRAFT_TTL_MS) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function hasActiveJessyDraft(draft: JessyOrderDraft | null): boolean {
  if (!draft) return false;
  return draft.items.length > 0 || draft.stage !== "BROWSING";
}

export function applyItemOpsToDraft(
  items: JessyDraftItem[],
  ops: JessyItemOp[],
  validProductIds: Set<string>
): JessyDraftItem[] {
  const qtyMap = new Map<string, number>();
  for (const item of items) {
    if (validProductIds.has(item.productId) && item.quantity > 0) {
      qtyMap.set(item.productId, item.quantity);
    }
  }

  for (const op of ops) {
    if (!validProductIds.has(op.productId)) continue;
    if (op.action === "REMOVE" || (op.action === "SET" && op.quantity <= 0)) {
      qtyMap.delete(op.productId);
      continue;
    }
    const clamped = Math.min(500, Math.max(1, Math.trunc(op.quantity)));
    if (op.action === "SET") {
      qtyMap.set(op.productId, clamped);
    } else {
      const next = Math.min(500, (qtyMap.get(op.productId) ?? 0) + clamped);
      qtyMap.set(op.productId, next);
    }
  }

  return Array.from(qtyMap.entries()).map(([productId, quantity]) => ({ productId, quantity }));
}

export function getMissingDraftFields(draft: JessyOrderDraft): MissingDraftField[] {
  const missing: MissingDraftField[] = [];
  if (draft.items.length === 0) missing.push("ITEMS");
  if (!draft.deliveryMethod) missing.push("DELIVERY_METHOD");
  if (!draft.customerName?.trim()) missing.push("CUSTOMER_NAME");
  if (!draft.customerPhone || normalizePhone(draft.customerPhone).length < 9) {
    missing.push("CUSTOMER_PHONE");
  }
  if (draft.deliveryMethod === "COLD_CHAIN") {
    if (!draft.addressText?.trim()) missing.push("ADDRESS");
    if (!draft.postalCode || !/^\d{5}$/.test(draft.postalCode.trim())) {
      missing.push("POSTAL_CODE");
    }
  }
  return missing;
}

export function computeNextDraftStage(draft: JessyOrderDraft): JessyDraftStage {
  if (draft.items.length === 0) return "BROWSING";
  return getMissingDraftFields(draft).length === 0 ? "AWAITING_CONFIRM" : "COLLECTING_INFO";
}

export function applyDecisionToDraft(
  current: JessyOrderDraft,
  decision: JessyAiDecision,
  options: {
    validProductIds: Set<string>;
    savedAddress?: SavedCustomerAddress | null;
    fallbackCustomerName?: string | null;
    now?: Date;
  }
): JessyOrderDraft {
  const next: JessyOrderDraft = {
    ...current,
    items: applyItemOpsToDraft(current.items, decision.itemOps ?? [], options.validProductIds),
    updatedAt: (options.now ?? new Date()).toISOString(),
  };

  if (decision.useSavedAddress && options.savedAddress) {
    next.deliveryMethod = "COLD_CHAIN";
    next.customerName = options.savedAddress.recipientName;
    next.customerPhone = normalizePhone(options.savedAddress.phone);
    next.addressText = options.savedAddress.addressLine;
    next.postalCode = options.savedAddress.postalCode;
  }

  if (decision.deliveryMethod) next.deliveryMethod = decision.deliveryMethod;
  if (decision.customerName?.trim()) next.customerName = decision.customerName.trim();
  if (decision.customerPhone?.trim()) {
    const normalized = normalizePhone(decision.customerPhone);
    if (normalized.length >= 9) next.customerPhone = normalized;
  }
  if (decision.addressText?.trim()) next.addressText = decision.addressText.trim();
  if (decision.postalCode?.trim() && /^\d{5}$/.test(decision.postalCode.trim())) {
    next.postalCode = decision.postalCode.trim();
  }
  if (decision.couponCode !== undefined && decision.couponCode !== null) {
    next.couponCode = decision.couponCode.trim().toUpperCase();
  }
  if (decision.note?.trim()) next.note = decision.note.trim();

  if (
    !next.customerName &&
    options.fallbackCustomerName &&
    !options.fallbackCustomerName.startsWith("LINE ") &&
    options.fallbackCustomerName !== "ลูกค้า LINE OA"
  ) {
    next.customerName = options.fallbackCustomerName;
  }

  next.stage = computeNextDraftStage(next);
  return next;
}
