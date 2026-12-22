export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  priceBaht: number;
  promoPriceBaht?: number | null;
  promotionId?: string;
  wholesalePriceBaht: number;
  bulkPriceBaht: number | null;
  bulkMinQty: number;
  packSize: number;
  weightGrams: number;
  imgUrl: string;
  quantity: number;
}

export interface AddCartItemInput {
  productId: string;
  slug: string;
  name: string;
  priceBaht: number;
  promoPriceBaht?: number | null;
  promotionId?: string;
  wholesalePriceBaht?: number;
  bulkPriceBaht?: number | null;
  bulkMinQty?: number;
  packSize?: number;
  weightGrams: number;
  imgUrl: string;
}

export interface CatalogActiveItem {
  id: string;
  slug: string;
  name: string;
  priceBaht: number;
  activePromoPriceBaht?: number | null;
  wholesalePriceBaht: number;
  bulkPriceBaht: number | null;
  bulkMinQty: number;
  packSize: number;
  weightGrams: number;
  platedImgUrl: string;
}

export async function fetchActiveCatalogMap(): Promise<Map<string, CatalogActiveItem> | null> {
  try {
    const res = await fetch("/api/store/catalog", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { products?: CatalogActiveItem[] };
    if (!Array.isArray(data.products)) return null;
    return new Map(data.products.map((p) => [p.id, p]));
  } catch {
    return null;
  }
}

function sameNullableNumber(a: number | null | undefined, b: number | null | undefined): boolean {
  const normA = a ?? null;
  const normB = b ?? null;
  if (normA === null && normB === null) return true;
  if (normA === null || normB === null) return false;
  return Math.abs(normA - normB) < 0.001;
}

export function reconcileCartWithActiveCatalog(
  items: readonly CartItem[],
  activeMap: ReadonlyMap<string, CatalogActiveItem>
): { nextItems: CartItem[]; removedCount: number; priceUpdatedCount: number } {
  const nextItems: CartItem[] = [];
  let removedCount = 0;
  let priceUpdatedCount = 0;

  for (const item of items) {
    const live = activeMap.get(item.productId);
    if (!live) {
      removedCount += 1;
      continue;
    }
    const nextPromo = item.promotionId
      ? item.promoPriceBaht ?? live.activePromoPriceBaht ?? null
      : live.activePromoPriceBaht ?? null;
    const priceChanged =
      !sameNullableNumber(item.priceBaht, live.priceBaht) ||
      !sameNullableNumber(item.promoPriceBaht, nextPromo) ||
      !sameNullableNumber(item.wholesalePriceBaht, live.wholesalePriceBaht) ||
      !sameNullableNumber(item.bulkPriceBaht, live.bulkPriceBaht) ||
      item.bulkMinQty !== live.bulkMinQty;
    if (priceChanged) {
      priceUpdatedCount += 1;
    }
    nextItems.push({
      ...item,
      slug: live.slug,
      name: live.name,
      priceBaht: live.priceBaht,
      promoPriceBaht: nextPromo,
      wholesalePriceBaht: live.wholesalePriceBaht,
      bulkPriceBaht: live.bulkPriceBaht,
      bulkMinQty: live.bulkMinQty,
      packSize: live.packSize,
      weightGrams: live.weightGrams,
      imgUrl: live.platedImgUrl,
    });
  }

  return { nextItems, removedCount, priceUpdatedCount };
}

export function loadCartFromStorage(storageKey: string): CartItem[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<CartItem>[];
    return parsed
      .filter((x): x is CartItem => Boolean(x.productId && x.name))
      .map((x) => ({
        ...x,
        wholesalePriceBaht: x.wholesalePriceBaht ?? x.priceBaht,
        bulkPriceBaht: x.bulkPriceBaht ?? null,
        bulkMinQty: x.bulkMinQty ?? 0,
        packSize: x.packSize ?? 1,
      }));
  } catch {
    return [];
  }
}

export function saveCartToStorage(storageKey: string, items: readonly CartItem[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
  } catch {
    // ignore quota error
  }
}

export function hasQuotePriceDrift(
  localResolvedLines: Readonly<Record<string, { unitPriceBaht: number }>>,
  quoteLines?: ReadonlyArray<{ productId: string; unitPriceBaht: number }>
): boolean {
  if (!quoteLines || quoteLines.length === 0) return false;
  for (const ql of quoteLines) {
    const local = localResolvedLines[ql.productId];
    if (!local) continue;
    if (Math.abs(local.unitPriceBaht - ql.unitPriceBaht) > 0.009) {
      return true;
    }
  }
  return false;
}
