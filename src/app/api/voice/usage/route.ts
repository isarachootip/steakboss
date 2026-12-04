import { NextResponse } from "next/server";
import { liveVoiceUsageReportSchema } from "@/schemas/ai-usage.schema";
import { recordLiveVoiceUsageBatch } from "@/services/ai-usage-recorder.service";

export async function POST(req: Request) {
  try {
    const rawText = await req.text();
    if (!rawText || rawText.length > 65_536) {
      return NextResponse.json({ error: "Invalid payload size" }, { status: 400 });
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = liveVoiceUsageReportSchema.safeParse(rawJson);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid usage report payload" }, { status: 400 });
    }

    const res = await recordLiveVoiceUsageBatch(parsed.data);
    if (!res.ok) {
      const status = res.reason === "INVALID_TOKEN" ? 401 : 404;
      return NextResponse.json({ error: res.reason }, { status });
    }

    return NextResponse.json({ ok: true, recordedEvents: res.recordedEvents }, { status: 200 });
  } catch (err) {
    console.error("[AI_USAGE] POST /api/voice/usage failed:", err);
    return NextResponse.json({ error: "Failed to record AI usage" }, { status: 500 });
  }
}
