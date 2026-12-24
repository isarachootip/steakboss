import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveServerMessage } from "@google/genai";
import type { LivePcmAudioController } from "@/lib/audio/pcm-audio-io";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";

const mockSendClientContent = vi.fn();
const mockSendToolResponse = vi.fn();
const mockClose = vi.fn();
let capturedConnectParams: {
  model: string;
  config: Record<string, unknown>;
  callbacks: {
    onmessage: (msg: LiveServerMessage) => void;
    onerror: (ev: ErrorEvent) => void;
    onclose: (ev: CloseEvent) => void;
  };
} | null = null;

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  class MockGoogleGenAI {
    live = {
      connect: vi.fn(async (params: typeof capturedConnectParams) => {
        capturedConnectParams = params;
        return {
          sendClientContent: mockSendClientContent,
          sendToolResponse: mockSendToolResponse,
          close: mockClose,
        };
      }),
    };
  }
  return { ...actual, GoogleGenAI: MockGoogleGenAI };
});

import { connectJessyLiveSession } from "@/hooks/jessy-live-connector";

const BASE_META: LiveVoiceSessionResponse = {
  token: "auth_tokens/test",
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
  systemInstruction: "คุณคือ น้อง Jessy",
};

function createFakeAudio(queuedMs = 0): LivePcmAudioController {
  return {
    playPcm24kBase64: vi.fn(),
    getQueuedPlaybackMs: vi.fn(() => queuedMs),
    interruptPlayback: vi.fn(),
    setMuted: vi.fn(),
    startMic: vi.fn(),
    stopAll: vi.fn(),
  } as unknown as LivePcmAudioController;
}

describe("connectJessyLiveSession protocol & caption safety", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    capturedConnectParams = null;
    mockSendClientContent.mockReset();
    mockSendToolResponse.mockReset();
    mockClose.mockReset();
    // Ensure window.setTimeout / clearTimeout work in node env
    if (typeof globalThis.window === "undefined") {
      (globalThis as unknown as { window: typeof globalThis }).window = globalThis;
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("never sends sendClientContent on setupComplete when suppressing greeting or resuming by handle", async () => {
    const onSetupComplete = vi.fn();
    const onResumptionUpdate = vi.fn();

    await connectJessyLiveSession({
      meta: BASE_META,
      audio: createFakeAudio(),
      suppressInitialGreeting: true,
      sessionResumptionHandle: "resume-handle-1",
      callbacks: {
        getOrderState: () => ({
          items: [], deliveryMethod: null, customerName: "", customerPhone: "",
          addressText: "", postalCode: "", couponCode: "", note: "",
        }),
        onSetupComplete,
        onSpeakingChange: vi.fn(),
        onActivity: vi.fn(),
        onTranscript: vi.fn(),
        onTurnComplete: vi.fn(),
        onResumptionUpdate,
        onStateChange: vi.fn(),
        onOrderCreated: vi.fn(),
        onError: vi.fn(),
        onClosed: vi.fn(),
      },
    });

    expect(capturedConnectParams?.config.sessionResumption).toEqual({ handle: "resume-handle-1" });
    expect(
      (capturedConnectParams?.config.realtimeInputConfig as { automaticActivityDetection?: { disabled?: boolean } })
        ?.automaticActivityDetection?.disabled
    ).toBe(true);

    capturedConnectParams?.callbacks.onmessage({ setupComplete: {} } as LiveServerMessage);
    expect(onSetupComplete).toHaveBeenCalledTimes(1);
    expect(mockSendClientContent).not.toHaveBeenCalled();

    capturedConnectParams?.callbacks.onmessage({
      sessionResumptionUpdate: { newHandle: "resume-handle-2", resumable: true },
    } as LiveServerMessage);
    expect(onResumptionUpdate).toHaveBeenCalledWith("resume-handle-2", true);
  });

  it("flushes pending captions into transcript without cancelling scheduled onTurnComplete", async () => {
    const onTranscript = vi.fn();
    const onTurnComplete = vi.fn();

    const handle = await connectJessyLiveSession({
      meta: BASE_META,
      audio: createFakeAudio(600),
      callbacks: {
        getOrderState: () => ({
          items: [], deliveryMethod: null, customerName: "", customerPhone: "",
          addressText: "", postalCode: "", couponCode: "", note: "",
        }),
        onSetupComplete: vi.fn(),
        onSpeakingChange: vi.fn(),
        onActivity: vi.fn(),
        onTranscript,
        onTurnComplete,
        onStateChange: vi.fn(),
        onOrderCreated: vi.fn(),
        onError: vi.fn(),
        onClosed: vi.fn(),
      },
    });

    capturedConnectParams?.callbacks.onmessage({
      serverContent: {
        outputTranscription: { text: "รับพอร์คชอป 2 แพ็คนะคะ" },
        turnComplete: true,
      },
    } as LiveServerMessage);

    // User presses PTT before playback finishes -> flushPendingCaptions must keep transcript AND allow turnComplete
    expect(onTranscript).not.toHaveBeenCalled();
    handle.flushPendingCaptions();
    expect(onTranscript).toHaveBeenCalledWith("JESSY", "รับพอร์คชอป 2 แพ็คนะคะ");

    vi.advanceTimersByTime(600);
    expect(onTurnComplete).toHaveBeenCalledTimes(1);
  });

  it("prompts Jessy to open with the active promotion campaign first on fresh calls", async () => {
    await connectJessyLiveSession({
      meta: {
        ...BASE_META,
        activePromotions: [
          {
            id: "promo-1",
            title: "โปรรับสิ้นปี",
            badgeText: "โปรโมชันพิเศษ",
            subtitle: "สั่งวันนี้ได้กินดีถึงปีใหม่",
            description: "ลดหนัก",
            dateRangeText: "21 ธ.ค. – 26 ธ.ค.",
            items: [
              {
                productId: "p-1",
                productName: "สเต็กหมู K แถม เกรวี่",
                regularPriceBaht: 68,
                promoPriceBaht: 49,
              },
            ],
          },
        ],
      },
      audio: createFakeAudio(),
      callbacks: {
        getOrderState: () => ({
          items: [], deliveryMethod: null, customerName: "", customerPhone: "",
          addressText: "", postalCode: "", couponCode: "", note: "",
        }),
        onSetupComplete: vi.fn(),
        onSpeakingChange: vi.fn(),
        onActivity: vi.fn(),
        onTranscript: vi.fn(),
        onTurnComplete: vi.fn(),
        onStateChange: vi.fn(),
        onOrderCreated: vi.fn(),
        onError: vi.fn(),
        onClosed: vi.fn(),
      },
    });

    capturedConnectParams?.callbacks.onmessage({ setupComplete: {} } as LiveServerMessage);
    expect(mockSendClientContent).toHaveBeenCalledTimes(1);
    const sent = mockSendClientContent.mock.calls[0]?.[0] as {
      turns: Array<{ parts: Array<{ text: string }> }>;
    };
    expect(sent.turns[0]?.parts[0]?.text).toContain("โปรโมชัน");
  });

  it("triggers onEmptyTurn without calling onResponseProgress when turnComplete has no audio, text, or toolCall", async () => {
    const onResponseProgress = vi.fn();
    const onEmptyTurn = vi.fn();
    const onTurnComplete = vi.fn();

    await connectJessyLiveSession({
      meta: BASE_META,
      audio: createFakeAudio(0),
      callbacks: {
        getOrderState: () => ({
          items: [], deliveryMethod: null, customerName: "", customerPhone: "",
          addressText: "", postalCode: "", couponCode: "", note: "",
        }),
        onSetupComplete: vi.fn(),
        onSpeakingChange: vi.fn(),
        onActivity: vi.fn(),
        onTranscript: vi.fn(),
        onTurnComplete,
        onResponseProgress,
        onEmptyTurn,
        onStateChange: vi.fn(),
        onOrderCreated: vi.fn(),
        onError: vi.fn(),
        onClosed: vi.fn(),
      },
    });

    capturedConnectParams?.callbacks.onmessage({
      serverContent: { turnComplete: true },
    } as LiveServerMessage);

    expect(onResponseProgress).not.toHaveBeenCalled();
    expect(onEmptyTurn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(50);
    expect(onTurnComplete).toHaveBeenCalledWith(false);
  });

  it("filters Vietnamese diacritic inputTranscription noise and fires onUnintelligibleInput instead of onTranscript", async () => {
    const onTranscript = vi.fn();
    const onUnintelligibleInput = vi.fn();

    await connectJessyLiveSession({
      meta: BASE_META,
      audio: createFakeAudio(0),
      callbacks: {
        getOrderState: () => ({
          items: [], deliveryMethod: null, customerName: "", customerPhone: "",
          addressText: "", postalCode: "", couponCode: "", note: "",
        }),
        onSetupComplete: vi.fn(),
        onSpeakingChange: vi.fn(),
        onActivity: vi.fn(),
        onTranscript,
        onTurnComplete: vi.fn(),
        onUnintelligibleInput,
        onStateChange: vi.fn(),
        onOrderCreated: vi.fn(),
        onError: vi.fn(),
        onClosed: vi.fn(),
      },
    });

    capturedConnectParams?.callbacks.onmessage({
      serverContent: { inputTranscription: { text: "nhìn đi đánh" } },
    } as LiveServerMessage);

    expect(onTranscript).not.toHaveBeenCalled();
    expect(onUnintelligibleInput).toHaveBeenCalledTimes(1);
  });
});
