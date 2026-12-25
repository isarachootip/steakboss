import { z } from "zod";
import type { QuickAddCatalogProduct } from "@/domain/cart-upsell";

const quickAddCatalogItemSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  priceBaht: z.number().nonnegative(),
  activePromoPriceBaht: z.number().nonnegative().nullable().optional().default(null),
  isOnPromotion: z.boolean().optional().default(false),
  wholesalePriceBaht: z.number().nonnegative().optional().default(0),
  bulkPriceBaht: z.number().nonnegative().nullable().optional().default(null),
  bulkMinQty: z.number().int().nonnegative().optional().default(0),
  packSize: z.number().int().positive().optional().default(1),
  weightGrams: z.number().nonnegative().optional().default(0),
  platedImgUrl: z.string().min(1),
  availableStock: z.number().int().optional().default(0),
  isNew: z.boolean().optional().default(false),
  tag: z.string().optional().default(""),
  sortOrder: z.number().int().optional().default(0),
});

const catalogResponseSchema = z.object({
  products: z.array(quickAddCatalogItemSchema),
});

const CACHE_TTL_MS = 60_000;

let cachedCatalog: QuickAddCatalogProduct[] | null = null;
let cachedAtMs = 0;
let inFlightRequest: Promise<QuickAddCatalogProduct[]> | null = null;

export function getCachedQuickAddCatalog(): QuickAddCatalogProduct[] | null {
  if (!cachedCatalog) return null;
  if (Date.now() - cachedAtMs > CACHE_TTL_MS) return null;
  return cachedCatalog;
}

export async function fetchQuickAddCatalog(): Promise<QuickAddCatalogProduct[]> {
  const fresh = getCachedQuickAddCatalog();
  if (fresh) return fresh;

  if (inFlightRequest) return inFlightRequest;

  inFlightRequest = (async () => {
    try {
      const res = await fetch("/api/store/catalog", { cache: "no-store" });
      if (!res.ok) return cachedCatalog ?? [];
      const json: unknown = await res.json();
      const parsed = catalogResponseSchema.safeParse(json);
      if (!parsed.success) return cachedCatalog ?? [];
      cachedCatalog = parsed.data.products;
      cachedAtMs = Date.now();
      return cachedCatalog;
    } catch {
      return cachedCatalog ?? [];
    } finally {
      inFlightRequest = null;
    }
  })();

  return inFlightRequest;
}
