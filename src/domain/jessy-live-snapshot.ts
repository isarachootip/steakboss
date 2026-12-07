import { z } from "zod";
import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import type { LiveQuoteSnapshot } from "@/hooks/jessy-live-tools";

export const LIVE_VOICE_SNAPSHOT_KEY = "sb_jessy_live_snapshot_v1";
export const LIVE_VOICE_SNAPSHOT_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const snapshotOrderItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(500),
});

const snapshotOrderStateSchema = z.object({
  items: z.array(snapshotOrderItemSchema),
  deliveryMethod: z.enum(["COLD_CHAIN", "FACTORY_PICKUP"]).nullable(),
  customerName: z.string(),
  customerPhone: z.string(),
  addressText: z.string(),
  postalCode: z.string(),
  couponCode: z.string(),
  note: z.string(),
});

const snapshotQuoteSchema = z
  .object({
    hasBackorder: z.boolean(),
    pricingTier: z.string(),
    totalPacks: z.number(),
    packsToWholesale: z.number(),
    subtotalBaht: z.number(),
    discountBaht: z.number(),
    shippingBaht: z.number().nullable(),
    totalBaht: z.number().nullable(),
    lines: z.array(
      z.object({
        productId: z.string(),
        quantity: z.number(),
        unitPriceBaht: z.number(),
        lineTotalBaht: z.number(),
      })
    ),
  })
  .nullable();

const snapshotTranscriptItemSchema = z.object({
  id: z.string(),
  speaker: z.enum(["USER", "JESSY", "SYSTEM"]),
  text: z.string(),
});

const liveVoiceSnapshotSchema = z.object({
  savedAt: z.number(),
  orderState: snapshotOrderStateSchema,
  quote: snapshotQuoteSchema,
  transcript: z.array(snapshotTranscriptItemSchema),
});

export interface LiveVoiceSessionSnapshot {
  orderState: LiveVoiceOrderState;
  quote: LiveQuoteSnapshot | null;
  transcript: LiveTranscriptItem[];
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function saveLiveVoiceSnapshot(
  snapshot: LiveVoiceSessionSnapshot,
  storage: StorageLike | null = getDefaultStorage(),
  now: number = Date.now()
): void {
  if (!storage) return;
  try {
    storage.setItem(
      LIVE_VOICE_SNAPSHOT_KEY,
      JSON.stringify({
        savedAt: now,
        orderState: snapshot.orderState,
        quote: snapshot.quote,
        transcript: snapshot.transcript.slice(-24),
      })
    );
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

export function loadLiveVoiceSnapshot(
  storage: StorageLike | null = getDefaultStorage(),
  now: number = Date.now()
): LiveVoiceSessionSnapshot | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(LIVE_VOICE_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = liveVoiceSnapshotSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      storage.removeItem(LIVE_VOICE_SNAPSHOT_KEY);
      return null;
    }
    if (now - parsed.data.savedAt > LIVE_VOICE_SNAPSHOT_TTL_MS) {
      storage.removeItem(LIVE_VOICE_SNAPSHOT_KEY);
      return null;
    }
    return {
      orderState: parsed.data.orderState,
      quote: parsed.data.quote,
      transcript: parsed.data.transcript,
    };
  } catch {
    return null;
  }
}

export function clearLiveVoiceSnapshot(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(LIVE_VOICE_SNAPSHOT_KEY);
  } catch {
    // Ignore storage errors
  }
}
