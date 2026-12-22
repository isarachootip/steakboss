import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDiscoveredLiveModelCache,
  createJessyLiveEphemeralToken,
  resolveGeminiLiveModel,
  type AuthTokenCreator,
} from "@/services/adapters/gemini-live-token.adapter";

describe("Gemini Live Ephemeral Token adapter", () => {
  beforeEach(() => {
    clearDiscoveredLiveModelCache();
  });

  it("auto-discovers bidiGenerateContent model from Gemini models endpoint and caches it", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          models: [
            { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
            {
              name: "models/gemini-3.1-flash-live-preview",
              supportedGenerationMethods: ["bidiGenerateContent"],
            },
          ],
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const first = await resolveGeminiLiveModel({ apiKey: "test-key", fetchFn: mockFetch });
    const second = await resolveGeminiLiveModel({ apiKey: "test-key", fetchFn: mockFetch });
    expect(first).toBe("gemini-3.1-flash-live-preview");
    expect(second).toBe("gemini-3.1-flash-live-preview");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("mints a single-use v1alpha ephemeral token locked to Aoede voice and Jessy tools", async () => {
    const createTokenFn = vi.fn<AuthTokenCreator>(async () => ({
      name: "auth_tokens/ephemeral-abc123",
    }));

    const result = await createJessyLiveEphemeralToken({
      apiKey: "server-secret-key",
      configuredModel: "gemini-2.5-flash-native-audio-preview-12-2025",
      systemInstruction: "คุณคือ น้อง Jessy",
      createTokenFn,
    });

    expect(result).toEqual({
      token: "auth_tokens/ephemeral-abc123",
      model: "gemini-2.5-flash-native-audio-preview-12-2025",
      voiceName: "Aoede",
      apiVersion: "v1alpha",
    });

    expect(createTokenFn).toHaveBeenCalledTimes(1);
    const arg = createTokenFn.mock.calls[0]?.[0];
    expect(arg?.config?.uses).toBe(1);
    expect(arg?.config?.liveConnectConstraints?.model).toBe(
      "models/gemini-2.5-flash-native-audio-preview-12-2025"
    );
    expect(
      arg?.config?.liveConnectConstraints?.config?.speechConfig?.voiceConfig?.prebuiltVoiceConfig
        ?.voiceName
    ).toBe("Aoede");
    expect(
      arg?.config?.liveConnectConstraints?.config?.realtimeInputConfig?.automaticActivityDetection
        ?.disabled
    ).toBe(true);
    expect(arg?.config?.liveConnectConstraints?.config?.sessionResumption).toEqual({});
    expect(
      arg?.config?.liveConnectConstraints?.config?.contextWindowCompression
    ).toEqual({
      triggerTokens: "24000",
      slidingWindow: {
        targetTokens: "12000",
      },
    });
  });

  it("configures AUTO mode VAD and forwards sessionResumptionHandle when provided", async () => {
    const createTokenFn = vi.fn<AuthTokenCreator>(async () => ({
      name: "auth_tokens/ephemeral-resume",
    }));

    await createJessyLiveEphemeralToken({
      apiKey: "server-secret-key",
      configuredModel: "gemini-2.5-flash-native-audio-preview-12-2025",
      systemInstruction: "คุณคือ น้อง Jessy",
      talkMode: "AUTO",
      sessionResumptionHandle: "resume-handle-999",
      createTokenFn,
    });

    const arg = createTokenFn.mock.calls[0]?.[0];
    expect(
      arg?.config?.liveConnectConstraints?.config?.realtimeInputConfig?.automaticActivityDetection
        ?.silenceDurationMs
    ).toBe(700);
    expect(arg?.config?.liveConnectConstraints?.config?.sessionResumption).toEqual({
      handle: "resume-handle-999",
    });
  });

  it("rejects cleanly when GEMINI_API_KEY is missing", async () => {
    const orig = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "";
    try {
      await expect(
        createJessyLiveEphemeralToken({
          apiKey: "",
          systemInstruction: "test",
        })
      ).rejects.toThrow("GEMINI_API_KEY");
    } finally {
      process.env.GEMINI_API_KEY = orig;
    }
  });
});
