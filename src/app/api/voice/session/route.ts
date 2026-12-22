import { NextResponse } from "next/server";
import { verifyLiveUsageReportToken } from "@/lib/auth/ai-usage-token";
import { getSession } from "@/lib/auth/session";
import { liveVoiceSessionRequestSchema } from "@/schemas/live-voice.schema";
import { createJessyLiveVoiceSession } from "@/services/live-voice-session.service";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_SESSIONS_PER_WINDOW = 8;
const MAX_RESUME_ROLLOVERS_PER_WINDOW = 20;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(
  key: string,
  maxAllowed: number = MAX_SESSIONS_PER_WINDOW,
  now: number = Date.now()
): boolean {
  const hits = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < WINDOW_MS);
  if (hits.length >= maxAllowed) {
    rateBuckets.set(key, hits);
    return true;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return false;
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.json().catch(() => ({}));
    const parsed = liveVoiceSessionRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "ข้อมูลคำขอไม่ถูกต้อง" }, { status: 400 });
    }

    const session = await getSession();
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip")?.trim() ||
      "local";
    const isVerifiedResume = Boolean(
      parsed.data.resumeUsageSessionId &&
        parsed.data.resumeUsageReportToken &&
        verifyLiveUsageReportToken(
          parsed.data.resumeUsageReportToken,
          parsed.data.resumeUsageSessionId
        )
    );
    const rateKey = isVerifiedResume
      ? `resume:${parsed.data.resumeUsageSessionId}`
      : session?.userId
        ? `u:${session.userId}`
        : `ip:${ip}`;
    const maxAllowed = isVerifiedResume
      ? MAX_RESUME_ROLLOVERS_PER_WINDOW
      : MAX_SESSIONS_PER_WINDOW;
    if (isRateLimited(rateKey, maxAllowed)) {
      return NextResponse.json(
        { error: "เปิดสายคุยบ่อยเกินกำหนด กรุณารอสักครู่แล้วลองใหม่ค่ะ" },
        { status: 429 }
      );
    }

    const data = await createJessyLiveVoiceSession({
      channel: parsed.data.channel,
      talkMode: parsed.data.talkMode,
      userId: session?.userId,
      resumeUsageSessionId: parsed.data.resumeUsageSessionId,
      resumeUsageReportToken: parsed.data.resumeUsageReportToken,
      resumeContext: parsed.data.resumeContext,
      sessionResumptionHandle: parsed.data.sessionResumptionHandle,
    });
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "ไม่สามารถเปิดห้องคุยเสียงสดได้ในขณะนี้";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
