import type { AssistantPanelTab } from "@/domain/assistant-fab-state";
import type { LiveVoiceOrderItem } from "@/domain/jessy-live-order-state";
import type { LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";
import type { AddCartItemInput } from "@/lib/cart-sync";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

export const ASSISTANT_VOICE_ROUTE = "/?assistant=voice";

const ACTIVE_VOICE_STATUSES: ReadonlySet<LiveVoiceStatus> = new Set<LiveVoiceStatus>([
  "CONNECTING",
  "LISTENING",
  "THINKING",
  "SPEAKING",
  "SUBMITTING",
]);

const CONVERSING_VOICE_STATUSES: ReadonlySet<LiveVoiceStatus> = new Set<LiveVoiceStatus>([
  "LISTENING",
  "THINKING",
  "SPEAKING",
]);

const ORDER_PAY_ROUTE_PATTERN = /^\/orders\/[^/]+\/pay(\/|$)/;

export function isVoiceCallActive(status: LiveVoiceStatus): boolean {
  return ACTIVE_VOICE_STATUSES.has(status);
}

export function isVoiceCallConversing(status: LiveVoiceStatus): boolean {
  return CONVERSING_VOICE_STATUSES.has(status);
}

export function shouldHideAssistantWidget(params: {
  pathname: string;
  cartDrawerOpen: boolean;
  voiceStatus: LiveVoiceStatus;
}): boolean {
  if (params.cartDrawerOpen) return true;
  if (params.pathname === "/voice" || params.pathname.startsWith("/voice/")) {
    return true;
  }
  if (ORDER_PAY_ROUTE_PATTERN.test(params.pathname) && !isVoiceCallActive(params.voiceStatus)) {
    return true;
  }
  return false;
}

export function resolvePanelCloseAction(voiceStatus: LiveVoiceStatus): "CLOSE" | "MINIMIZE" {
  return isVoiceCallActive(voiceStatus) ? "MINIMIZE" : "CLOSE";
}

export type VoiceMicOrbState =
  | "DISCONNECTED"
  | "BUSY"
  | "SPEAKING"
  | "LISTENING"
  | "MUTED";

export function resolveVoiceMicOrbState(
  status: LiveVoiceStatus,
  isMuted: boolean
): VoiceMicOrbState {
  if (status === "CONNECTING" || status === "THINKING" || status === "SUBMITTING") {
    return "BUSY";
  }
  if (status === "SPEAKING") return "SPEAKING";
  if (status === "LISTENING") return isMuted ? "MUTED" : "LISTENING";
  return "DISCONNECTED";
}

export function resolveAssistantAutoOpenTab(
  search: string | URLSearchParams
): AssistantPanelTab | null {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const raw = params.get("assistant")?.trim().toLowerCase();
  if (raw === "voice") return "VOICE";
  if (raw === "chat") return "CHAT";
  return null;
}

export function stripAssistantQueryParam(
  pathname: string,
  search: string,
  hash = ""
): string {
  const params = new URLSearchParams(search);
  params.delete("assistant");
  const nextQuery = params.toString();
  return `${pathname}${nextQuery ? `?${nextQuery}` : ""}${hash}`;
}

export function buildExternalVoiceBrowserUrl(currentHref: string): string {
  const url = new URL(currentHref);
  url.searchParams.set("assistant", "voice");
  url.searchParams.set("openExternalBrowser", "1");
  return url.toString();
}

export interface VoiceCartTransferItem {
  input: AddCartItemInput;
  quantity: number;
}

export function mapVoiceItemsToCartInputs(
  items: readonly LiveVoiceOrderItem[],
  catalog: readonly LiveCatalogItem[]
): VoiceCartTransferItem[] {
  const catalogMap = new Map(catalog.map((item) => [item.id, item]));
  const result: VoiceCartTransferItem[] = [];

  for (const item of items) {
    if (item.quantity <= 0) continue;
    const product = catalogMap.get(item.productId);
    if (!product) continue;

    result.push({
      quantity: item.quantity,
      input: {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        priceBaht: product.priceBaht,
        wholesalePriceBaht: product.wholesalePriceBaht,
        bulkPriceBaht: product.bulkPriceBaht ?? null,
        bulkMinQty: product.bulkMinQty ?? 0,
        packSize: product.packSize ?? 1,
        weightGrams: product.weightGrams,
        imgUrl: product.platedImgUrl,
      },
    });
  }

  return result;
}
