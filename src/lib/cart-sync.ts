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

export function reconcileCartWithActiveCatalog(
  items: readonly CartItem[],
  activeMap: ReadonlyMap<string, CatalogActiveItem>
): { nextItems: CartItem[]; removedCount: number } {
  const nextItems: CartItem[] = [];
  let removedCount = 0;

  for (const item of items) {
    const live = activeMap.get(item.productId);
    if (!live) {
      removedCount += 1;
      continue;
    }
    nextItems.push({
      ...item,
      slug: live.slug,
      name: live.name,
      priceBaht: live.priceBaht,
      promoPriceBaht: item.promotionId
        ? item.promoPriceBaht ?? live.activePromoPriceBaht ?? null
        : live.activePromoPriceBaht ?? null,
      wholesalePriceBaht: live.wholesalePriceBaht,
      bulkPriceBaht: live.bulkPriceBaht,
      bulkMinQty: live.bulkMinQty,
      packSize: live.packSize,
      weightGrams: live.weightGrams,
      imgUrl: live.platedImgUrl,
    });
  }

  return { nextItems, removedCount };
}
