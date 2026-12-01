export interface SearchablePoProduct {
  id: string;
  sku: string;
  name: string;
  stockQty: number;
  costBaht?: number;
  categoryId?: string;
  categoryName?: string;
  categorySortOrder?: number;
}

export interface PoCategoryOption {
  id: string;
  name: string;
  sortOrder: number;
  count: number;
}

export function extractPoCategories(
  products: readonly SearchablePoProduct[]
): PoCategoryOption[] {
  const map = new Map<string, PoCategoryOption>();
  for (const p of products) {
    const id = p.categoryId ?? "UNCATEGORIZED";
    const name = p.categoryName?.trim() || "อื่นๆ";
    const existing = map.get(id);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(id, {
        id,
        name,
        sortOrder: p.categorySortOrder ?? 999,
        count: 1,
      });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "th")
  );
}

export function filterPoProducts<T extends SearchablePoProduct>(
  products: readonly T[],
  query: string,
  options?: {
    categoryId?: string;
    excludeIds?: ReadonlySet<string>;
    limit?: number;
  }
): T[] {
  const excludeIds = options?.excludeIds;
  const categoryId = options?.categoryId;
  const limit = options?.limit ?? 12;
  const normalized = query.trim().toLowerCase();
  const tokens = normalized ? normalized.split(/\s+/).filter(Boolean) : [];

  const available = products.filter((p) => {
    if (excludeIds?.has(p.id)) return false;
    if (categoryId && categoryId !== "ALL") {
      return (p.categoryId ?? "UNCATEGORIZED") === categoryId;
    }
    return true;
  });

  if (tokens.length === 0) {
    return available.slice(0, limit);
  }

  const scored: Array<{ item: T; score: number }> = [];
  for (const item of available) {
    const skuLower = item.sku.toLowerCase();
    const nameLower = item.name.toLowerCase();
    const haystack = `${skuLower} ${nameLower}`;

    if (!tokens.every((token) => haystack.includes(token))) {
      continue;
    }

    let score = 0;
    if (skuLower === normalized) score += 100;
    else if (skuLower.startsWith(normalized)) score += 60;
    if (nameLower.startsWith(normalized)) score += 50;
    else if (nameLower.includes(normalized)) score += 30;
    for (const token of tokens) {
      if (nameLower.includes(token)) score += 10;
      if (skuLower.includes(token)) score += 5;
    }

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, "th"));
  return scored.slice(0, limit).map((s) => s.item);
}
