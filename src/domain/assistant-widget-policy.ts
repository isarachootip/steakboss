import type { LiveVoiceOrderItem } from "@/domain/jessy-live-order-state";
import type { LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";
import type { AddCartItemInput } from "@/lib/cart-sync";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

const ACTIVE_VOICE_STATUSES: ReadonlySet<LiveVoiceStatus> = new Set<LiveVoiceStatus>([
  "CONNECTING",
  "LISTENING",
  "SPEAKING",
  "SUBMITTING",
]);

const ORDER_PAY_ROUTE_PATTERN = /^\/orders\/[^/]+\/pay(\/|$)/;

export function isVoiceCallActive(status: LiveVoiceStatus): boolean {
  return ACTIVE_VOICE_STATUSES.has(status);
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
