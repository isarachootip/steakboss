import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { handleIncomingChatMessage } from "@/services/chatbot.service";

const webChatSchema = z.object({
  sessionId: z.string().trim().min(4).max(80),
  message: z.string().trim().min(1).max(1000),
});

const webChatModeSchema = z.object({
  sessionId: z.string().trim().min(4).max(80),
  mode: z.literal("BOT"),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId")?.trim();
  if (!sessionId) {
    return NextResponse.json({ messages: [], mode: "BOT" });
  }
  const thread = await db.chatThread.findUnique({
    where: { channel_externalId: { channel: "WEB", externalId: sessionId } },
    include: { messages: { orderBy: { createdAt: "desc" }, take: 50 } },
  });
  return NextResponse.json({
    mode: thread?.mode ?? "BOT",
    messages: thread ? [...thread.messages].reverse() : [],
  });
}

export async function POST(req: Request) {
  const body = await req.json();
  const parsed = webChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "ข้อความไม่ถูกต้อง" }, { status: 400 });
  }
  const session = await getSession();
  const result = await handleIncomingChatMessage({
    channel: "WEB",
    externalId: parsed.data.sessionId,
    customerName: session?.name,
    userId: session?.role === "CUSTOMER" ? session.userId : undefined,
    content: parsed.data.message,
  });
  return NextResponse.json(result);
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const parsed = webChatModeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const thread = await db.chatThread.findUnique({
    where: { channel_externalId: { channel: "WEB", externalId: parsed.data.sessionId } },
  });
  const reply = "กลับมาคุยกับบอสบอทแล้วครับ ถามเรื่องเมนู ค่าส่ง หรือติดตามพัสดุได้เลยครับ";
  if (thread) {
    await db.chatThread.update({
      where: { id: thread.id },
      data: { mode: "BOT", lastMessageAt: new Date() },
    });
    await db.chatMessage.create({
      data: { threadId: thread.id, sender: "BOT", content: reply },
    });
  }
  return NextResponse.json({ mode: "BOT" as const, reply });
}
