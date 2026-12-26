import { db } from "@/lib/db";
import {
  buildJessyLiveSystemInstruction,
  JESSY_LIVE_MAX_DURATION_SEC,
  JESSY_LIVE_SILENCE_TIMEOUT_SEC,
} from "@/domain/jessy-live-config";
import { splitVoiceCatalogByScope } from "@/domain/voice-menu-mask";
import {
  buildLivePromotionSummaries,
  buildVoiceKmFromPromotions,
} from "@/domain/voice-promotion-context";
import type {
  LiveSavedAddress,
  LiveTalkMode,
  LiveVoiceSessionResponse,
} from "@/schemas/live-voice.schema";
import { createJessyLiveEphemeralToken } from "./adapters/gemini-live-token.adapter";
import { createLiveVoiceUsageSession } from "./ai-usage-recorder.service";
import { listCatalogProducts } from "./product.service";
import { listActivePromotions } from "./promotion.service";
import { getStoreSettings } from "./settings.service";
import { listActiveVoiceKmForLive } from "./voice-km.service";
import { listVoiceMasksMap } from "./voice-menu-mask.service";

export async function createJessyLiveVoiceSession(params: {
  channel: "LINE" | "WEB";
  talkMode?: LiveTalkMode;
  userId?: string;
  resumeUsageSessionId?: string;
  resumeUsageReportToken?: string;
  resumeContext?: string;
  sessionResumptionHandle?: string;
}): Promise<LiveVoiceSessionResponse> {
  const [products, settings, user, masksMap, baseKmEntries, activePromotions] = await Promise.all([
    listCatalogProducts(),
    getStoreSettings(),
    params.userId
      ? db.user.findUnique({
          where: { id: params.userId },
          select: {
            name: true,
            phone: true,
            lineUserId: true,
            addresses: { orderBy: { isDefault: "desc" }, take: 1 },
          },
        })
      : Promise.resolve(null),
    listVoiceMasksMap().catch(() => new Map()),
    listActiveVoiceKmForLive().catch(() => []),
    listActivePromotions().catch(() => []),
  ]);

  const rawCatalog = products.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    categoryName: p.categoryName,
    priceBaht: Math.round(p.priceBaht),
    wholesalePriceBaht: Math.round(p.wholesalePriceBaht),
    bulkPriceBaht: p.bulkPriceBaht !== null ? Math.round(p.bulkPriceBaht) : null,
    bulkMinQty: p.bulkMinQty,
    activePromoPriceBaht:
      p.activePromoPriceBaht !== null ? Math.round(p.activePromoPriceBaht) : null,
    packSize: p.packSize,
    weightGrams: p.weightGrams,
    availableStock: p.availableStock,
    tag: p.tag,
    isBundle: p.isBundle,
    platedImgUrl: p.platedImgUrl,
  }));
  const { primaryCatalog: catalog, fallbackCatalog } = splitVoiceCatalogByScope(
    rawCatalog,
    masksMap,
    { activePromotions }
  );
  const livePromotions = buildLivePromotionSummaries(activePromotions, masksMap);
  const kmEntries = [
    ...buildVoiceKmFromPromotions(activePromotions, masksMap),
    ...baseKmEntries,
  ];

  const addr = user?.addresses[0];
  const savedAddress: LiveSavedAddress | null = addr
    ? {
        recipientName: addr.recipientName,
        phone: addr.phone,
        addressLine: addr.addressLine,
        postalCode: addr.postalCode,
      }
    : null;

  const systemInstruction = buildJessyLiveSystemInstruction({
    catalog,
    fallbackCatalog,
    activePromotions: livePromotions,
    wholesaleMinPacks: settings.wholesaleMinPacks,
    bkkShipBaht: Math.round(settings.bkkShipBaht),
    upcShipBaht: Math.round(settings.upcShipBaht),
    freeShipThreshold: Math.round(settings.freeShipThreshold),
    savedAddress,
    resumeContext: params.resumeContext,
  });

  const talkMode: LiveTalkMode = params.talkMode ?? "PTT";
  const liveToken = await createJessyLiveEphemeralToken({
    systemInstruction,
    talkMode,
    sessionResumptionHandle: params.sessionResumptionHandle,
  });
  const effectiveChannel =
    params.channel === "LINE" || user?.lineUserId ? "LINE" : "WEB";

  let usageMeta: { usageSessionId: string; usageReportToken: string } | null = null;
  try {
    usageMeta = await createLiveVoiceUsageSession({
      channel: effectiveChannel,
      model: liveToken.model,
      userId: params.userId ?? null,
      customerName: user?.name ?? null,
      resumeUsageSessionId: params.resumeUsageSessionId,
      resumeUsageReportToken: params.resumeUsageReportToken,
    });
  } catch (err) {
    console.error("[AI_USAGE] createLiveVoiceUsageSession failed:", err);
  }

  return {
    token: liveToken.token,
    model: liveToken.model,
    voiceName: liveToken.voiceName,
    apiVersion: liveToken.apiVersion,
    talkMode,
    maxDurationSec: JESSY_LIVE_MAX_DURATION_SEC,
    silenceTimeoutSec: JESSY_LIVE_SILENCE_TIMEOUT_SEC,
    channel: effectiveChannel,
    customerName: user?.name ?? null,
    customerPhone: user?.phone ?? null,
    savedAddress,
    wholesaleMinPacks: settings.wholesaleMinPacks,
    bkkShipBaht: settings.bkkShipBaht,
    upcShipBaht: settings.upcShipBaht,
    freeShipThreshold: settings.freeShipThreshold,
    catalog,
    fallbackCatalog,
    activePromotions: livePromotions,
    kmEntries,
    systemInstruction,
    ...(usageMeta ?? {}),
  };
}
