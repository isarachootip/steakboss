import { db } from "@/lib/db";
import { buildSttCatalogHints } from "@/domain/ai-catalog-context";
import {
  transcribeThaiAudioWithGemini,
} from "./adapters/gemini-audio.adapter";
import { downloadLineMessageContent, type LineMessagePayload } from "./adapters/line.adapter";
import { buildSteakbossQuickReply } from "./adapters/line-flex";
import { handleIncomingChatMessage } from "./chatbot.service";
import type { JessyExtractFn } from "./jessy-order.service";
import { resolvePublicHttpsBaseUrl } from "./line-payment-reply.service";
import { listCatalogProducts } from "./product.service";

export interface LineAudioHandlerParams {
  lineUserId: string;
  customerName: string;
  userId?: string;
  messageId: string;
  downloadFn?: (
    messageId: string
  ) => Promise<{ buffer: Buffer; contentType: string } | null>;
  transcribeFn?: typeof transcribeThaiAudioWithGemini;
  extractFn?: JessyExtractFn;
}

export interface LineAudioHandlerResult {
  threadId: string;
  mode: "BOT" | "HUMAN" | "AUDIO_FALLBACK";
  transcript: string | null;
  reply: string | null;
  flexMessages?: LineMessagePayload[];
}

export async function handleIncomingLineAudio(
  params: LineAudioHandlerParams
): Promise<LineAudioHandlerResult> {
  const thread = await db.chatThread.upsert({
    where: { channel_externalId: { channel: "LINE", externalId: params.lineUserId } },
    update: {
      lastMessageAt: new Date(),
      customerName: params.customerName,
      ...(params.userId ? { userId: params.userId } : {}),
    },
    create: {
      channel: "LINE",
      externalId: params.lineUserId,
      customerName: params.customerName || "ลูกค้า LINE OA",
      userId: params.userId ?? null,
      mode: "BOT",
    },
  });

  if (thread.mode === "HUMAN") {
    await db.chatMessage.create({
      data: { threadId: thread.id, sender: "CUSTOMER", content: "[ส่งข้อความเสียงผ่าน LINE]" },
    });
    return { threadId: thread.id, mode: "HUMAN", transcript: null, reply: null };
  }

  const download = params.downloadFn ?? ((id: string) => downloadLineMessageContent(id));
  const downloaded = await download(params.messageId);
  const quickReply = buildSteakbossQuickReply(resolvePublicHttpsBaseUrl());

  if (!downloaded) {
    const reply =
      "ขออภัยค่ะ น้อง Jessy ไม่สามารถดาวน์โหลดข้อความเสียงได้ รบกวนส่งเสียงใหม่อีกครั้งหรือพิมพ์เมนูที่ต้องการได้เลยนะคะ";
    await db.chatMessage.create({ data: { threadId: thread.id, sender: "BOT", content: reply } });
    return {
      threadId: thread.id,
      mode: "AUDIO_FALLBACK",
      transcript: null,
      reply,
      flexMessages: [{ type: "text", text: reply, quickReply }],
    };
  }

  const catalog = await listCatalogProducts();
  const transcribe = params.transcribeFn ?? transcribeThaiAudioWithGemini;
  const stt = await transcribe({
    buffer: downloaded.buffer,
    mimeType: downloaded.contentType,
    catalogHints: buildSttCatalogHints(catalog, 40),
    usageCtx: {
      threadId: thread.id,
      userId: params.userId ?? thread.userId ?? undefined,
      channel: "LINE",
      customerName: params.customerName || thread.customerName,
    },
  });

  if (!stt || stt.inaudible || !stt.transcript.trim()) {
    await db.chatMessage.create({
      data: { threadId: thread.id, sender: "CUSTOMER", content: "[ส่งข้อความเสียงผ่าน LINE - ฟังไม่ชัดเจน]" },
    });
    const reply =
      "ขออภัยค่ะ น้อง Jessy ฟังเสียงไม่ค่อยชัด รบกวนพูดช้าลงอีกนิดแล้วส่งเสียงใหม่ หรือพิมพ์ชื่อเมนูสเต๊กที่ต้องการได้เลยนะคะ 🥩";
    await db.chatMessage.create({ data: { threadId: thread.id, sender: "BOT", content: reply } });
    return {
      threadId: thread.id,
      mode: "AUDIO_FALLBACK",
      transcript: null,
      reply,
      flexMessages: [{ type: "text", text: reply, quickReply }],
    };
  }

  const cleanTranscript = stt.transcript.trim();
  const result = await handleIncomingChatMessage({
    channel: "LINE",
    externalId: params.lineUserId,
    customerName: params.customerName,
    userId: params.userId ?? thread.userId ?? undefined,
    content: cleanTranscript,
    storedCustomerContent: `[เสียง]: ${cleanTranscript}`,
    isVoiceInput: true,
    jessyExtractFn: params.extractFn,
  });

  return {
    threadId: result.threadId,
    mode: result.mode,
    transcript: cleanTranscript,
    reply: result.reply,
    flexMessages: result.flexMessages,
  };
}
