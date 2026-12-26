import type { LiveCatalogItem } from "@/schemas/live-voice.schema";
import type { PromotionDto } from "./promotion-types";

export interface VoiceMaskOverlay {
  voiceName: string;
  aliases: string[];
  voiceNote: string;
  isVisible: boolean;
  isPinned: boolean;
  sortOrder: number;
}

export interface ApplyVoiceMaskOptions {
  activePromotions?: readonly PromotionDto[];
  onlyPromotionOrMasked?: boolean;
}

const PHONETIC_ALIAS_RULES: Array<[RegExp, string[]]> = [
  [/พอร์คชอป|pork\s*chop/i, ["พ๊อคช๊อป", "พร้อมช่อง", "พอกชอป", "pork chop"]],
  [/ริบอาย|rib\s*eye/i, ["ริปอาย", "ribeye", "rib eye"]],
  [/ทีโบน|t[\s-]*bone/i, ["ที โบน", "t-bone", "tbone"]],
  [/สตริปลอย|strip\s*loin/i, ["สตริปลอยน์", "striploin"]],
  [/เซอร์ลอย|sirloin/i, ["เซอร์ลอยน์", "sirloin"]],
  [/แซลมอน|salmon/i, ["แซลม่อน", "ปลาแซลมอน", "salmon"]],
  [/ซาบะ|saba/i, ["ปลาซาบะ", "saba"]],
  [/แบล็คเปปเปอร์|พริกไทยดำ|black\s*pepper/i, ["พริกไทยดำ", "แบลคเปปเปอร์"]],
  [/สไปซี่|spicy/i, ["เผ็ด", "ไก่เผ็ด", "spicy"]],
  [/หมูสันนอก|สันนอก/i, ["สันนอกหมู", "หมูสันนอก"]],
  [/หมูสันคอ|สันคอ/i, ["สันคอหมู", "หมูสันคอ"]],
  [/ไก่/i, ["สเต๊กไก่"]],
  [/เนื้อ/i, ["สเต๊กเนื้อ"]],
  [/หมู/i, ["สเต๊กหมู"]],
];

export function cleanSpokenProductName(rawName: string): string {
  return rawName
    .replace(/\b\d+(?:\.\d+)?\s*(?:g|kg|ml|กรัม|กิโล(?:กรัม)?)\b/gi, "")
    .replace(/\[[^\]]*]/g, "")
    .replace(/\((?:[^)]*g|[^)]*กรัม|[^)]*แพ็ค)[^)]*\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function generateDefaultVoiceMask(product: {
  name: string;
  subtitle?: string;
  categoryName?: string;
}): { voiceName: string; aliases: string[]; voiceNote: string } {
  const voiceName = cleanSpokenProductName(product.name).slice(0, 80);
  const aliasSet = new Set<string>();
  const haystack = `${product.name} ${product.subtitle ?? ""} ${product.categoryName ?? ""}`;

  for (const [pattern, candidates] of PHONETIC_ALIAS_RULES) {
    if (pattern.test(haystack)) {
      for (const alias of candidates) {
        if (alias.toLowerCase() !== voiceName.toLowerCase()) {
          aliasSet.add(alias);
        }
      }
    }
  }

  const shortStem = voiceName.replace(/^สเต๊ก(?:หมู|เนื้อ|ไก่|ปลา)?\s*/i, "").trim();
  if (shortStem.length >= 2 && shortStem !== voiceName) {
    aliasSet.add(shortStem);
  }

  return {
    voiceName,
    aliases: Array.from(aliasSet).slice(0, 12),
    voiceNote: (product.subtitle ?? "").trim().slice(0, 120),
  };
}

function indexActivePromotionsByProduct(
  promotions: readonly PromotionDto[]
): Map<string, { titles: string[]; bestPromoPriceBaht: number }> {
  const map = new Map<string, { titles: string[]; bestPromoPriceBaht: number }>();
  for (const promo of promotions) {
    const title = promo.title.trim();
    for (const item of promo.items) {
      const price = Math.max(0, Math.round(Number(item.promoPriceBaht)));
      const cur = map.get(item.productId);
      if (!cur) {
        map.set(item.productId, {
          titles: title ? [title] : [],
          bestPromoPriceBaht: price,
        });
      } else {
        if (title && !cur.titles.includes(title)) cur.titles.push(title);
        if (price < cur.bestPromoPriceBaht) cur.bestPromoPriceBaht = price;
      }
    }
  }
  return map;
}

export function applyVoiceMaskToCatalog(
  catalog: LiveCatalogItem[],
  masks: Map<string, VoiceMaskOverlay>,
  options?: ApplyVoiceMaskOptions
): LiveCatalogItem[] {
  const promoByProduct = indexActivePromotionsByProduct(options?.activePromotions ?? []);
  const strictScope = Boolean(options?.onlyPromotionOrMasked);
  const out: Array<{ item: LiveCatalogItem; isPromoted: boolean; sortOrder: number; idx: number }> = [];

  for (let idx = 0; idx < catalog.length; idx += 1) {
    const base = catalog[idx]!;
    const mask = masks.get(base.id);
    if (mask && !mask.isVisible) continue;

    const promoEntry = promoByProduct.get(base.id);
    const resolvedPromoPrice =
      base.activePromoPriceBaht != null
        ? Math.round(base.activePromoPriceBaht)
        : promoEntry
          ? promoEntry.bestPromoPriceBaht
          : null;
    const isPromoted = Boolean(promoEntry) || resolvedPromoPrice != null;

    if (strictScope && !isPromoted && !mask) continue;

    const voiceName = mask?.voiceName.trim() || undefined;
    const voiceAliases = mask?.aliases.filter((a) => a.trim().length > 0);
    const voiceNote = mask?.voiceNote.trim() || undefined;

    out.push({
      item: {
        ...base,
        ...(resolvedPromoPrice !== null ? { activePromoPriceBaht: resolvedPromoPrice } : {}),
        ...(promoEntry && promoEntry.titles.length > 0
          ? { promoCampaignTitles: promoEntry.titles }
          : {}),
        ...(voiceName ? { voiceName } : {}),
        ...(voiceAliases && voiceAliases.length > 0 ? { voiceAliases } : {}),
        ...(voiceNote ? { voiceNote } : {}),
        ...(mask?.isPinned ? { voicePinned: true } : {}),
      },
      isPromoted,
      sortOrder: mask ? mask.sortOrder : 10_000 + idx,
      idx,
    });
  }

  return out
    .sort((a, b) => {
      const promoDiff = Number(b.isPromoted) - Number(a.isPromoted);
      if (promoDiff !== 0) return promoDiff;
      const pinDiff = Number(Boolean(b.item.voicePinned)) - Number(Boolean(a.item.voicePinned));
      if (pinDiff !== 0) return pinDiff;
      return a.sortOrder - b.sortOrder || a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

export interface ScopedVoiceCatalog {
  primaryCatalog: LiveCatalogItem[];
  fallbackCatalog: LiveCatalogItem[];
}

export function splitVoiceCatalogByScope(
  catalog: LiveCatalogItem[],
  masks: Map<string, VoiceMaskOverlay>,
  options?: Pick<ApplyVoiceMaskOptions, "activePromotions">
): ScopedVoiceCatalog {
  const primaryCatalog = applyVoiceMaskToCatalog(catalog, masks, {
    activePromotions: options?.activePromotions,
    onlyPromotionOrMasked: true,
  });
  const primaryIds = new Set(primaryCatalog.map((item) => item.id));
  const allVisible = applyVoiceMaskToCatalog(catalog, masks, {
    activePromotions: options?.activePromotions,
    onlyPromotionOrMasked: false,
  });
  const fallbackCatalog = allVisible.filter((item) => !primaryIds.has(item.id));
  return { primaryCatalog, fallbackCatalog };
}

export function getAllVoiceOrderableCatalog(
  meta: { catalog: LiveCatalogItem[]; fallbackCatalog?: LiveCatalogItem[] } | null | undefined
): LiveCatalogItem[] {
  if (!meta) return [];
  if (!meta.fallbackCatalog?.length) return meta.catalog;
  const seen = new Set(meta.catalog.map((item) => item.id));
  return [
    ...meta.catalog,
    ...meta.fallbackCatalog.filter((item) => !seen.has(item.id)),
  ];
}
