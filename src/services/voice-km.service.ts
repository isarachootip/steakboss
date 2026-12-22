import type { VoiceKmEntry } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  buildVoiceKmFromCookingGuides,
  DEFAULT_VOICE_KM_STARTERS,
} from "@/domain/voice-km-search";
import {
  voiceKmCategorySchema,
  type LiveVoiceKmItem,
  type PatchVoiceKmEntryInput,
  type UpsertVoiceKmEntryInput,
  type VoiceKmCategory,
  type VoiceKmEntryDto,
} from "@/schemas/voice-km.schema";
import { listPublishedGuides } from "./content.service";

const keywordsSchema = z.array(z.string().trim().min(1));

function parseKeywordsJson(raw: string): string[] {
  try {
    const checked = keywordsSchema.safeParse(JSON.parse(raw));
    return checked.success ? checked.data : [];
  } catch {
    return [];
  }
}

function mapKmRow(row: VoiceKmEntry): VoiceKmEntryDto {
  const parsedCat = voiceKmCategorySchema.safeParse(row.category);
  const category: VoiceKmCategory = parsedCat.success ? parsedCat.data : "GENERAL";
  return {
    id: row.id,
    category,
    question: row.question,
    keywords: parseKeywordsJson(row.keywordsJson),
    spokenAnswer: row.spokenAnswer,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listVoiceKmAdmin(): Promise<VoiceKmEntryDto[]> {
  const rows = await db.voiceKmEntry.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(mapKmRow);
}

export async function listActiveVoiceKmForLive(): Promise<LiveVoiceKmItem[]> {
  const [rows, guides] = await Promise.all([
    db.voiceKmEntry.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    listPublishedGuides(),
  ]);

  const manualItems: LiveVoiceKmItem[] = rows.map((row) => {
    const dto = mapKmRow(row);
    return {
      id: dto.id,
      category: dto.category,
      question: dto.question,
      keywords: dto.keywords,
      spokenAnswer: dto.spokenAnswer,
      source: "KM",
    };
  });

  const guideItems = buildVoiceKmFromCookingGuides(guides);
  return [...manualItems, ...guideItems];
}

export async function createVoiceKmEntry(
  input: UpsertVoiceKmEntryInput
): Promise<VoiceKmEntryDto> {
  const row = await db.voiceKmEntry.create({
    data: {
      category: input.category,
      question: input.question,
      keywordsJson: JSON.stringify(input.keywords),
      spokenAnswer: input.spokenAnswer,
      isActive: input.isActive,
      sortOrder: input.sortOrder,
    },
  });
  return mapKmRow(row);
}

export async function updateVoiceKmEntry(
  id: string,
  input: PatchVoiceKmEntryInput
): Promise<VoiceKmEntryDto> {
  const row = await db.voiceKmEntry.update({
    where: { id },
    data: {
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.question !== undefined ? { question: input.question } : {}),
      ...(input.keywords !== undefined ? { keywordsJson: JSON.stringify(input.keywords) } : {}),
      ...(input.spokenAnswer !== undefined ? { spokenAnswer: input.spokenAnswer } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });
  return mapKmRow(row);
}

export async function deleteVoiceKmEntry(id: string): Promise<void> {
  await db.voiceKmEntry.delete({ where: { id } });
}

export async function seedStarterVoiceKmEntries(): Promise<{ createdCount: number }> {
  const existing = await db.voiceKmEntry.findMany({ select: { question: true } });
  const existingSet = new Set(existing.map((e) => e.question.trim().toLowerCase()));
  const toCreate = DEFAULT_VOICE_KM_STARTERS.filter(
    (item) => !existingSet.has(item.question.trim().toLowerCase())
  );
  if (toCreate.length === 0) return { createdCount: 0 };

  const result = await db.voiceKmEntry.createMany({
    data: toCreate.map((item) => ({
      category: item.category,
      question: item.question,
      keywordsJson: JSON.stringify(item.keywords),
      spokenAnswer: item.spokenAnswer,
      isActive: item.isActive,
      sortOrder: item.sortOrder,
    })),
  });
  return { createdCount: result.count };
}
