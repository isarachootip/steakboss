import { GoogleGenAI, Modality, type CreateAuthTokenParameters } from "@google/genai";
import {
  buildJessyContextWindowCompressionConfig,
  buildJessyLiveToolDeclarations,
  buildJessyRealtimeInputConfig,
  buildJessySessionResumptionConfig,
  DEFAULT_JESSY_LIVE_MODEL,
  DEFAULT_JESSY_LIVE_VOICE,
  JESSY_LIVE_MAX_DURATION_SEC,
  pickPreferredLiveModel,
  type GeminiModelListEntry,
  type LiveTalkMode,
} from "@/domain/jessy-live-config";

const MODEL_CACHE_TTL_MS = 60 * 60 * 1000;
let cachedDiscoveredModel: { model: string; expiresAt: number } | null = null;

export function clearDiscoveredLiveModelCache(): void {
  cachedDiscoveredModel = null;
}

export async function resolveGeminiLiveModel(options?: {
  apiKey?: string;
  configuredModel?: string;
  fetchFn?: typeof fetch;
}): Promise<string> {
  const configured = (options?.configuredModel ?? process.env.GEMINI_LIVE_MODEL ?? "").trim();
  if (configured) return configured;

  if (cachedDiscoveredModel && Date.now() < cachedDiscoveredModel.expiresAt) {
    return cachedDiscoveredModel.model;
  }

  const apiKey = (options?.apiKey ?? process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey) return DEFAULT_JESSY_LIVE_MODEL;

  const fetchImpl = options?.fetchFn ?? fetch;
  try {
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const json = (await res.json()) as { models?: GeminiModelListEntry[] };
      const picked = pickPreferredLiveModel(json.models ?? []);
      if (picked) {
        cachedDiscoveredModel = { model: picked, expiresAt: Date.now() + MODEL_CACHE_TTL_MS };
        return picked;
      }
    }
  } catch {
    // Fall back to default model
  }
  return DEFAULT_JESSY_LIVE_MODEL;
}

export type AuthTokenCreator = (
  params: CreateAuthTokenParameters
) => Promise<{ name?: string }>;

export interface CreateLiveTokenResult {
  token: string;
  model: string;
  voiceName: string;
  apiVersion: "v1alpha";
}

export async function createJessyLiveEphemeralToken(params: {
  systemInstruction: string;
  talkMode?: LiveTalkMode;
  sessionResumptionHandle?: string;
  apiKey?: string;
  configuredModel?: string;
  voiceName?: string;
  fetchFn?: typeof fetch;
  createTokenFn?: AuthTokenCreator;
}): Promise<CreateLiveTokenResult> {
  const apiKey = (params.apiKey ?? process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new Error("ยังไม่ได้ตั้งค่า GEMINI_API_KEY บนเซิร์ฟเวอร์สำหรับระบบเสียงสด");
  }

  const model = await resolveGeminiLiveModel({
    apiKey,
    configuredModel: params.configuredModel,
    fetchFn: params.fetchFn,
  });
  const voiceName =
    (params.voiceName ?? process.env.GEMINI_LIVE_VOICE ?? "").trim() ||
    DEFAULT_JESSY_LIVE_VOICE;

  const now = Date.now();
  const newSessionExpireTime = new Date(now + 90_000).toISOString();
  const expireTime = new Date(now + (JESSY_LIVE_MAX_DURATION_SEC + 60) * 1000).toISOString();

  const createToken: AuthTokenCreator =
    params.createTokenFn ??
    (async (req) => {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: "v1alpha" },
      });
      return ai.authTokens.create(req);
    });

  const authToken = await createToken({
    config: {
      uses: 1,
      newSessionExpireTime,
      expireTime,
      liveConnectConstraints: {
        model: `models/${model}`,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          systemInstruction: {
            parts: [{ text: params.systemInstruction }],
          },
          tools: [{ functionDeclarations: buildJessyLiveToolDeclarations() }],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          realtimeInputConfig: buildJessyRealtimeInputConfig(params.talkMode ?? "PTT"),
          sessionResumption: buildJessySessionResumptionConfig(params.sessionResumptionHandle),
          contextWindowCompression: buildJessyContextWindowCompressionConfig(),
          temperature: 0.4,
        },
      },
    },
  });

  const token = authToken.name?.trim();
  if (!token) {
    throw new Error("ไม่สามารถออก Ephemeral Token สำหรับห้องเสียงสดได้");
  }

  return { token, model, voiceName, apiVersion: "v1alpha" };
}
