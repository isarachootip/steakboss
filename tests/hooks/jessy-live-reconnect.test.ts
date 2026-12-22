import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";
import type { LiveSessionRunnerDeps } from "@/hooks/jessy-live-runner-types";

const mockFetchMeta = vi.fn();

vi.mock("@/hooks/jessy-live-connector", () => ({
  fetchLiveVoiceSessionMeta: (...args: unknown[]) => mockFetchMeta(...args),
}));

import { reconnectManagedJessyLiveSocket } from "@/hooks/jessy-live-reconnect";

const META: LiveVoiceSessionResponse = {
  token: "auth_tokens/fresh",
  model: "gemini-2.5-flash-native-audio-preview-12-2025",
  voiceName: "Aoede",
  apiVersion: "v1alpha",
  talkMode: "PTT",
  maxDurationSec: 600,
  silenceTimeoutSec: 60,
  channel: "WEB",
  customerName: null,
  customerPhone: null,
  savedAddress: null,
  wholesaleMinPacks: 10,
  bkkShipBaht: 60,
  upcShipBaht: 120,
  freeShipThreshold: 990,
  catalog: [],
  systemInstruction: "sys",
};

function makeDeps(resumptionHandle: string | null): LiveSessionRunnerDeps {
  return {
    liveHandleRef: { current: null },
    audioRef: { current: {} as LivePcmAudioController },
    orderStateRef: {
      current: {
        items: [], deliveryMethod: null, customerName: "", customerPhone: "",
        addressText: "", postalCode: "", couponCode: "", note: "",
      },
    },
    sessionMetaRef: { current: META },
    transcriptRef: { current: [{ id: "1", speaker: "USER", text: "มีพอร์คชอปไหม" }] },
    usageTrackerRef: { current: null },
    resumptionHandleRef: { current: resumptionHandle },
    talkModeRef: { current: "PTT" },
    lastActivityAtRef: { current: 0 },
    isSpeakingRef: { current: false },
    setupReadyRef: { current: false },
    closingByUserRef: { current: false },
    startNewBubbleRef: { current: true },
    sessionSeqRef: { current: 1 },
    recoveryCountRef: { current: 0 },
    watchdogTimerRef: { current: null },
    triggerWatchdogRef: { current: null },
    manualRefreshRef: { current: null },
    switchTalkModeRef: { current: null },
    forceReleasePtt: vi.fn(),
    clearWatchdog: vi.fn(),
    closeSocketOnly: vi.fn(),
    stopResources: vi.fn(),
    pushTranscript: vi.fn(),
    setStatus: vi.fn(),
    setSessionMeta: vi.fn(),
    setOrderState: vi.fn(),
    setQuote: vi.fn(),
    setCreatedOrder: vi.fn(),
    setError: vi.fn(),
  };
}

describe("reconnectManagedJessyLiveSocket", () => {
  beforeEach(() => {
    mockFetchMeta.mockReset();
    mockFetchMeta.mockResolvedValue(META);
  });

  it("uses saved sessionResumptionHandle on rollover and suppresses initial greeting", async () => {
    const deps = makeDeps("handle-live-1");
    const openSocket = vi.fn().mockResolvedValue(undefined);
    const failSession = vi.fn();

    await reconnectManagedJessyLiveSocket({
      deps,
      silent: true,
      useResumptionHandle: true,
      openSocket,
      failSession,
    });

    expect(mockFetchMeta).toHaveBeenCalledWith(
      expect.objectContaining({
        talkMode: "PTT",
        sessionResumptionHandle: "handle-live-1",
      })
    );
    expect(openSocket).toHaveBeenCalledWith(
      deps,
      META,
      deps.audioRef.current,
      expect.objectContaining({
        suppressInitialGreeting: true,
        sessionResumptionHandle: "handle-live-1",
      })
    );
    expect(failSession).not.toHaveBeenCalled();
  });

  it("clears expired handle and automatically falls back to resumeContext without handle", async () => {
    const deps = makeDeps("expired-handle");
    const openSocket = vi
      .fn()
      .mockRejectedValueOnce(new Error("Invalid session handle"))
      .mockResolvedValueOnce(undefined);
    const failSession = vi.fn();

    await reconnectManagedJessyLiveSocket({
      deps,
      silent: false,
      useResumptionHandle: true,
      openSocket,
      failSession,
    });

    expect(deps.resumptionHandleRef.current).toBeNull();
    expect(openSocket).toHaveBeenCalledTimes(2);
    expect(openSocket.mock.calls[1]?.[3]).toEqual(
      expect.objectContaining({
        isRecovery: true,
        initialUserPrompt: expect.stringContaining("มีพอร์คชอปไหม"),
      })
    );
    expect(failSession).not.toHaveBeenCalled();
  });
});
