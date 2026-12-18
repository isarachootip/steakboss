import type { PromotionStatus } from "./promotion-types";

export type {
  PromotionDto,
  PromotionItemDto,
  PromotionItemInput,
  PromotionStatus,
  ValidatedPromotionInput,
} from "./promotion-types";

export interface PromotionScheduleLike {
  isActive: boolean;
  archivedAt?: Date | string | null;
  startDate: Date | string | null;
  endDate: Date | string | null;
}

function toTimestamp(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

export function getPromotionStatus(
  promo: PromotionScheduleLike,
  now: Date = new Date()
): PromotionStatus {
  if (promo.archivedAt) return "ARCHIVED";
  if (!promo.isActive) return "INACTIVE";

  const nowMs = now.getTime();
  const startMs = toTimestamp(promo.startDate);
  const endMs = toTimestamp(promo.endDate);

  if (startMs !== null && nowMs < startMs) return "SCHEDULED";
  if (endMs !== null && nowMs > endMs) return "EXPIRED";
  return "ACTIVE";
}

export function filterActivePromotions<
  T extends PromotionScheduleLike & { sortOrder: number },
>(promotions: readonly T[], now: Date = new Date()): T[] {
  return promotions
    .filter((item) => getPromotionStatus(item, now) === "ACTIVE")
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function filterPublicPromotions<
  T extends PromotionScheduleLike & { sortOrder: number },
>(promotions: readonly T[], now: Date = new Date()): T[] {
  const rank = (item: T): number =>
    getPromotionStatus(item, now) === "ACTIVE" ? 0 : 1;
  return promotions
    .filter((item) => {
      const st = getPromotionStatus(item, now);
      return st === "ACTIVE" || st === "SCHEDULED";
    })
    .sort((a, b) => rank(a) - rank(b) || a.sortOrder - b.sortOrder);
}

export function partitionPromotionsByHistory<
  T extends PromotionScheduleLike & {
    sortOrder: number;
    updatedAt?: Date | string | null;
  },
>(promotions: readonly T[], now: Date = new Date()): { current: T[]; history: T[] } {
  const current = filterPublicPromotions(promotions, now);
  const currentSet = new Set(current);
  const historyTs = (item: T): number =>
    toTimestamp(item.archivedAt) ?? toTimestamp(item.updatedAt) ?? 0;

  const history = promotions
    .filter((item) => !currentSet.has(item))
    .sort((a, b) => historyTs(b) - historyTs(a));

  return { current, history };
}

export function resolvePublicUrl(
  url: string | null | undefined,
  baseUrl: string
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const normalizedBase = baseUrl.trim().replace(/\/+$/, "");
  if (!normalizedBase) return null;
  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${normalizedBase}${normalizedPath}`;
}
