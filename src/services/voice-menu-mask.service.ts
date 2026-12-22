import { z } from "zod";
import { db } from "@/lib/db";
import { resolveProductPromoPricing } from "@/domain/campaign-pricing";
import {
  generateDefaultVoiceMask,
  type VoiceMaskOverlay,
} from "@/domain/voice-menu-mask";
import type {
  UpsertVoiceMenuMaskInput,
  VoiceMenuMaskAdminRow,
} from "@/schemas/voice-km.schema";
import { listActivePromotions } from "./promotion.service";

const aliasesSchema = z.array(z.string().trim().min(1));

function parseAliasesJson(raw: string): string[] {
  try {
    const checked = aliasesSchema.safeParse(JSON.parse(raw));
    return checked.success ? checked.data : [];
  } catch {
    return [];
  }
}

export async function listVoiceMasksMap(): Promise<Map<string, VoiceMaskOverlay>> {
  const rows = await db.voiceMenuMask.findMany();
  const map = new Map<string, VoiceMaskOverlay>();
  for (const row of rows) {
    map.set(row.productId, {
      voiceName: row.voiceName,
      aliases: parseAliasesJson(row.aliasesJson),
      voiceNote: row.voiceNote,
      isVisible: row.isVisible,
      isPinned: row.isPinned,
      sortOrder: row.sortOrder,
    });
  }
  return map;
}

type PromoSummary = { titles: string[]; bestPrice: number };

async function loadActivePromoIndex(): Promise<Map<string, PromoSummary>> {
  const promos = await listActivePromotions().catch(() => []);
  const map = new Map<string, PromoSummary>();
  for (const promo of promos) {
    const title = promo.title.trim();
    for (const item of promo.items) {
      const price = Math.round(item.promoPriceBaht);
      const cur = map.get(item.productId);
      if (!cur) {
        map.set(item.productId, { titles: title ? [title] : [], bestPrice: price });
      } else {
        if (title && !cur.titles.includes(title)) cur.titles.push(title);
        if (price < cur.bestPrice) cur.bestPrice = price;
      }
    }
  }
  return map;
}

function buildAdminMaskRow(
  p: {
    id: string;
    sku: string;
    name: string;
    priceBaht: number;
    weightGrams: number;
    isActive: boolean;
    sortOrder: number;
    promotionPriceBaht: number | null;
    promotionStart: Date | null;
    promotionEnd: Date | null;
    category: { name: string };
  },
  mask: {
    voiceName: string;
    aliasesJson: string;
    voiceNote: string;
    isVisible: boolean;
    isPinned: boolean;
    sortOrder: number;
    updatedAt: Date;
  } | null,
  promoInfo: PromoSummary | undefined,
  now: Date
): VoiceMenuMaskAdminRow {
  const pricing = resolveProductPromoPricing(p, now);
  const activePromoPriceBaht =
    pricing.promoPriceBaht !== null
      ? Math.round(pricing.promoPriceBaht)
      : promoInfo
        ? promoInfo.bestPrice
        : null;
  return {
    productId: p.id,
    sku: p.sku,
    productName: p.name,
    categoryName: p.category.name,
    priceBaht: Math.round(p.priceBaht),
    activePromoPriceBaht,
    isOnPromotion: Boolean(promoInfo) || pricing.isOnPromotion,
    promoCampaignTitles: promoInfo?.titles ?? [],
    weightGrams: p.weightGrams,
    isActive: p.isActive,
    hasCustomMask: Boolean(mask),
    voiceName: mask?.voiceName ?? "",
    aliases: mask ? parseAliasesJson(mask.aliasesJson) : [],
    voiceNote: mask?.voiceNote ?? "",
    isVisible: mask ? mask.isVisible : true,
    isPinned: mask ? mask.isPinned : false,
    sortOrder: mask ? mask.sortOrder : p.sortOrder,
    updatedAt: mask ? mask.updatedAt.toISOString() : null,
  };
}

export async function listVoiceMenuMasksAdmin(): Promise<VoiceMenuMaskAdminRow[]> {
  const now = new Date();
  const [products, promoIndex] = await Promise.all([
    db.product.findMany({
      include: { category: { select: { name: true } }, voiceMask: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    loadActivePromoIndex(),
  ]);
  return products.map((p) => buildAdminMaskRow(p, p.voiceMask, promoIndex.get(p.id), now));
}

export async function upsertVoiceMenuMask(
  productId: string,
  input: UpsertVoiceMenuMaskInput
): Promise<VoiceMenuMaskAdminRow> {
  const product = await db.product.findUnique({
    where: { id: productId },
    include: { category: { select: { name: true } } },
  });
  if (!product) throw new Error("ไม่พบสินค้าที่ระบุ");

  const payload = {
    voiceName: input.voiceName,
    aliasesJson: JSON.stringify(input.aliases),
    voiceNote: input.voiceNote,
    isVisible: input.isVisible,
    isPinned: input.isPinned,
    sortOrder: input.sortOrder,
  };
  const [saved, promoIndex] = await Promise.all([
    db.voiceMenuMask.upsert({
      where: { productId },
      create: { productId, ...payload },
      update: payload,
    }),
    loadActivePromoIndex(),
  ]);
  return buildAdminMaskRow(product, saved, promoIndex.get(product.id), new Date());
}

export async function autoPrefillVoiceMenuMasks(): Promise<{ createdCount: number }> {
  const products = await db.product.findMany({
    where: { isActive: true, voiceMask: null },
    include: { category: { select: { name: true } } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  if (products.length === 0) return { createdCount: 0 };

  const data = products.map((p) => {
    const gen = generateDefaultVoiceMask({
      name: p.name,
      subtitle: p.subtitle,
      categoryName: p.category.name,
    });
    return {
      productId: p.id,
      voiceName: gen.voiceName,
      aliasesJson: JSON.stringify(gen.aliases),
      voiceNote: gen.voiceNote,
      isVisible: true,
      isPinned: Boolean(p.tag?.trim() || p.isBundle),
      sortOrder: p.sortOrder,
    };
  });

  const result = await db.voiceMenuMask.createMany({
    data,
    skipDuplicates: true,
  });
  return { createdCount: result.count };
}
