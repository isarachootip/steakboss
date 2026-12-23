import { db } from "@/lib/db";
import { buildPromotionPromptSummary, pickPromotionFirstSamples } from "@/domain/promotion-recommendation";
import {
  applyDecisionToDraft, createEmptyJessyDraft, extractDeterministicDecision,
  hasActiveJessyDraft, isExplicitOrderIntentText, parseJessyDraft,
} from "@/domain/jessy-order-draft";
import type { JessyAiDecision } from "@/schemas/jessy-order.schema";
import { extractJessyOrderIntentWithGemini } from "./adapters/gemini-order-intent.adapter";
import { buildSteakbossQuickReply } from "./adapters/line-flex";
import { confirmJessyOrderDraft, loadSavedCustomerAddress, quoteDraftSafe, saveThreadDraft } from "./jessy-order-draft-repo";
import { buildJessyBrowsingReply, buildJessyProgressReply, type JessyReplyResult } from "./jessy-order-replies";
import { resolvePublicHttpsBaseUrl } from "./line-payment-reply.service";
import { listCatalogProducts } from "./product.service";
import { listActivePromotions } from "./promotion.service";
import { getStoreSettings } from "./settings.service";

export { confirmJessyOrderDraft } from "./jessy-order-draft-repo";
export type JessyExtractFn = typeof extractJessyOrderIntentWithGemini;

export async function tryHandleJessyLineOrder(params: {
  threadId: string;
  lineUserId: string;
  customerName: string;
  userId?: string;
  text: string;
  isVoiceInput?: boolean;
  extractFn?: JessyExtractFn;
}): Promise<JessyReplyResult | null> {
  const thread = await db.chatThread.findUnique({
    where: { id: params.threadId },
    select: { orderDraftJson: true },
  });
  const currentDraft = parseJessyDraft(thread?.orderDraftJson);
  const draftActive = hasActiveJessyDraft(currentDraft);

  if (!draftActive && !params.isVoiceInput && !isExplicitOrderIntentText(params.text)) {
    return null;
  }

  const [catalog, settings, customerCtx, recentMsgs, activePromotions] = await Promise.all([
    listCatalogProducts(),
    getStoreSettings(),
    loadSavedCustomerAddress(params.userId, params.lineUserId),
    db.chatMessage.findMany({
      where: { threadId: params.threadId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { sender: true, content: true },
    }),
    listActivePromotions().catch(() => []),
  ]);

  const extractImpl = params.extractFn ?? extractJessyOrderIntentWithGemini;
  let decision: JessyAiDecision | null = await extractImpl({
    text: params.text,
    draft: currentDraft,
    catalog: catalog.map((p) => ({
      id: p.id, name: p.name, categoryName: p.categoryName, weightGrams: p.weightGrams,
      priceBaht: p.priceBaht, wholesalePriceBaht: p.wholesalePriceBaht,
      bulkPriceBaht: p.bulkPriceBaht, bulkMinQty: p.bulkMinQty,
      activePromoPriceBaht: p.activePromoPriceBaht, availableStock: p.availableStock,
    })),
    activePromotionsSummary: buildPromotionPromptSummary(activePromotions),
    recentMessages: recentMsgs.reverse(),
    savedAddress: customerCtx.savedAddress,
    wholesaleMinPacks: settings.wholesaleMinPacks,
    usageCtx: { threadId: params.threadId, userId: params.userId, channel: "LINE", customerName: params.customerName },
  });

  if (!decision) {
    decision = extractDeterministicDecision({
      text: params.text,
      draft: currentDraft,
      catalog: catalog.map((p) => ({ id: p.id, name: p.name, categoryName: p.categoryName })),
      savedAddress: customerCtx.savedAddress,
    });
  }

  if (
    !decision ||
    decision.intent === "NOT_ORDER" ||
    (decision.intent === "ASK_QUESTION" && !draftActive)
  ) {
    return null;
  }

  if (decision.intent === "CANCEL_DRAFT") {
    await saveThreadDraft(params.threadId, null);
    const text =
      "น้อง Jessy ยกเลิกรายการในตะกร้าให้เรียบร้อยแล้วค่ะ หากอยากสั่งใหม่แจ้งน้อง Jessy ได้ทุกเมื่อเลยนะคะ 🥩";
    return {
      text,
      flexMessages: [{ type: "text", text, quickReply: buildSteakbossQuickReply(resolvePublicHttpsBaseUrl()) }],
    };
  }

  if (decision.intent === "CONFIRM_ORDER" && currentDraft && currentDraft.items.length > 0) {
    return confirmJessyOrderDraft({
      threadId: params.threadId,
      lineUserId: params.lineUserId,
      customerName: params.customerName,
      draft: currentDraft,
    });
  }

  const validIds = new Set(catalog.map((p) => p.id));
  const nextDraft = applyDecisionToDraft(currentDraft ?? createEmptyJessyDraft(), decision, {
    validProductIds: validIds,
    savedAddress: customerCtx.savedAddress,
    fallbackCustomerName: params.customerName,
  });

  await saveThreadDraft(params.threadId, nextDraft);
  if (nextDraft.items.length === 0) {
    return buildJessyBrowsingReply({
      assistantMessage: decision.assistantMessage,
      promoCampaignTitle: activePromotions[0]?.title,
      popularSamples: pickPromotionFirstSamples(catalog, activePromotions, 4),
    });
  }

  const quoted = await quoteDraftSafe(nextDraft, customerCtx.userRole === "WHOLESALE");
  return buildJessyProgressReply({ draft: nextDraft, quoted, savedAddress: customerCtx.savedAddress });
}

export async function handleJessyPostback(params: {
  lineUserId: string;
  customerName: string;
  action: string;
  method?: string;
}): Promise<JessyReplyResult> {
  const thread = await db.chatThread.findUnique({
    where: { channel_externalId: { channel: "LINE", externalId: params.lineUserId } },
    select: { id: true, userId: true, orderDraftJson: true },
  });
  const quickReply = buildSteakbossQuickReply(resolvePublicHttpsBaseUrl());
  const draft = parseJessyDraft(thread?.orderDraftJson);

  if (!thread || !draft || draft.items.length === 0) {
    const text =
      "ตอนนี้ยังไม่มีรายการค้างในตะกร้าค่ะ ส่งเสียงหรือพิมพ์เมนูสเต๊กที่ต้องการให้น้อง Jessy ได้เลยนะคะ 🥩";
    return { text, flexMessages: [{ type: "text", text, quickReply }] };
  }

  if (params.action === "jessy_cancel_draft") {
    await saveThreadDraft(thread.id, null);
    const text = "น้อง Jessy ยกเลิกรายการสั่งซื้อให้เรียบร้อยแล้วค่ะ หากต้องการสั่งใหม่แจ้งได้เลยนะคะ";
    await db.chatMessage.create({ data: { threadId: thread.id, sender: "BOT", content: text } });
    return { text, flexMessages: [{ type: "text", text, quickReply }] };
  }

  if (params.action === "jessy_confirm_order") {
    const res = await confirmJessyOrderDraft({
      threadId: thread.id,
      lineUserId: params.lineUserId,
      customerName: params.customerName,
      draft,
    });
    await db.chatMessage.create({ data: { threadId: thread.id, sender: "BOT", content: res.text } });
    return res;
  }

  const [catalog, customerCtx] = await Promise.all([
    listCatalogProducts(),
    loadSavedCustomerAddress(thread.userId ?? undefined, params.lineUserId),
  ]);
  const decision: JessyAiDecision =
    params.action === "jessy_use_saved_addr"
      ? { intent: "ORDER_UPDATE", itemOps: [], useSavedAddress: true }
      : {
          intent: "ORDER_UPDATE",
          itemOps: [],
          deliveryMethod: params.method === "FACTORY_PICKUP" ? "FACTORY_PICKUP" : "COLD_CHAIN",
        };
  const nextDraft = applyDecisionToDraft(draft, decision, {
    validProductIds: new Set(catalog.map((p) => p.id)),
    savedAddress: customerCtx.savedAddress,
    fallbackCustomerName: params.customerName,
  });
  await saveThreadDraft(thread.id, nextDraft);
  const quoted = await quoteDraftSafe(nextDraft, customerCtx.userRole === "WHOLESALE");
  const res = buildJessyProgressReply({ draft: nextDraft, quoted, savedAddress: customerCtx.savedAddress });
  await db.chatMessage.create({ data: { threadId: thread.id, sender: "BOT", content: res.text } });
  return res;
}
