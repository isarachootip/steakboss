import { z } from "zod";
import { db } from "@/lib/db";
import {
  generateDefaultVoiceMask,
  type VoiceMaskOverlay,
} from "@/domain/voice-menu-mask";
import type {
  UpsertVoiceMenuMaskInput,
  VoiceMenuMaskAdminRow,
} from "@/schemas/voice-km.schema";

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

export async function listVoiceMenuMasksAdmin(): Promise<VoiceMenuMaskAdminRow[]> {
  const products = await db.product.findMany({
    include: {
      category: { select: { name: true } },
      voiceMask: true,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return products.map((p) => {
    const mask = p.voiceMask;
    return {
      productId: p.id,
      sku: p.sku,
      productName: p.name,
      categoryName: p.category.name,
      priceBaht: Math.round(p.priceBaht),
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
  });
}

export async function upsertVoiceMenuMask(
  productId: string,
  input: UpsertVoiceMenuMaskInput
): Promise<VoiceMenuMaskAdminRow> {
  const product = await db.product.findUnique({
    where: { id: productId },
    include: { category: { select: { name: true } } },
  });
  if (!product) {
    throw new Error("ไม่พบสินค้าที่ระบุ");
  }

  const saved = await db.voiceMenuMask.upsert({
    where: { productId },
    create: {
      productId,
      voiceName: input.voiceName,
      aliasesJson: JSON.stringify(input.aliases),
      voiceNote: input.voiceNote,
      isVisible: input.isVisible,
      isPinned: input.isPinned,
      sortOrder: input.sortOrder,
    },
    update: {
      voiceName: input.voiceName,
      aliasesJson: JSON.stringify(input.aliases),
      voiceNote: input.voiceNote,
      isVisible: input.isVisible,
      isPinned: input.isPinned,
      sortOrder: input.sortOrder,
    },
  });

  return {
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    categoryName: product.category.name,
    priceBaht: Math.round(product.priceBaht),
    weightGrams: product.weightGrams,
    isActive: product.isActive,
    hasCustomMask: true,
    voiceName: saved.voiceName,
    aliases: parseAliasesJson(saved.aliasesJson),
    voiceNote: saved.voiceNote,
    isVisible: saved.isVisible,
    isPinned: saved.isPinned,
    sortOrder: saved.sortOrder,
    updatedAt: saved.updatedAt.toISOString(),
  };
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
