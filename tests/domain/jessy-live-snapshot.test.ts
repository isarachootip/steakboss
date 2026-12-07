import { describe, expect, it } from "vitest";
import {
  clearLiveVoiceSnapshot,
  LIVE_VOICE_SNAPSHOT_TTL_MS,
  loadLiveVoiceSnapshot,
  saveLiveVoiceSnapshot,
  type StorageLike,
} from "@/domain/jessy-live-snapshot";
import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

const SAMPLE_STATE: LiveVoiceOrderState = {
  items: [{ productId: "p-tbone", quantity: 2 }],
  deliveryMethod: "FACTORY_PICKUP",
  customerName: "คุณต้น",
  customerPhone: "0812345678",
  addressText: "",
  postalCode: "",
  couponCode: "",
  note: "",
};

describe("Jessy live voice session snapshot persistence", () => {
  it("saves and restores an unfinished order state and transcript within TTL", () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;

    saveLiveVoiceSnapshot(
      {
        orderState: SAMPLE_STATE,
        quote: null,
        transcript: [{ id: "1", speaker: "USER", text: "เอาทีโบน 2 แพ็ค" }],
      },
      storage,
      now
    );

    const loaded = loadLiveVoiceSnapshot(storage, now + 60_000);
    expect(loaded).not.toBeNull();
    expect(loaded?.orderState.items).toEqual([{ productId: "p-tbone", quantity: 2 }]);
    expect(loaded?.orderState.deliveryMethod).toBe("FACTORY_PICKUP");
    expect(loaded?.transcript).toHaveLength(1);
  });

  it("drops expired snapshots older than TTL", () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;

    saveLiveVoiceSnapshot(
      {
        orderState: SAMPLE_STATE,
        quote: null,
        transcript: [{ id: "1", speaker: "USER", text: "เอาทีโบน 2 แพ็ค" }],
      },
      storage,
      now
    );

    const expired = loadLiveVoiceSnapshot(storage, now + LIVE_VOICE_SNAPSHOT_TTL_MS + 1);
    expect(expired).toBeNull();
  });

  it("clears snapshot cleanly and ignores corrupted JSON", () => {
    const storage = createMemoryStorage();
    storage.setItem("sb_jessy_live_snapshot_v1", "{bad-json");
    expect(loadLiveVoiceSnapshot(storage)).toBeNull();

    saveLiveVoiceSnapshot(
      {
        orderState: SAMPLE_STATE,
        quote: null,
        transcript: [{ id: "1", speaker: "USER", text: "เอาทีโบน" }],
      },
      storage
    );
    clearLiveVoiceSnapshot(storage);
    expect(loadLiveVoiceSnapshot(storage)).toBeNull();
  });
});
