import {
  liveVoiceSessionResponseSchema,
  type LiveVoiceSessionResponse,
} from "@/schemas/live-voice.schema";

export interface FetchLiveVoiceSessionOptions {
  resume?: {
    usageSessionId: string;
    usageReportToken: string;
  };
  resumeContext?: string;
}

export async function fetchLiveVoiceSessionMeta(
  options?: FetchLiveVoiceSessionOptions
): Promise<LiveVoiceSessionResponse> {
  const channel =
    typeof window !== "undefined" && localStorage.getItem("sb_order_channel") === "LINE"
      ? "LINE"
      : "WEB";
  const resumeContext = options?.resumeContext?.trim().slice(0, 3000);
  const res = await fetch("/api/voice/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      channel,
      ...(options?.resume
        ? {
            resumeUsageSessionId: options.resume.usageSessionId,
            resumeUsageReportToken: options.resume.usageReportToken,
          }
        : {}),
      ...(resumeContext ? { resumeContext } : {}),
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error((json as { error?: string }).error || "เปิดสายคุยไม่สำเร็จ");
  }
  return liveVoiceSessionResponseSchema.parse(json);
}

export function formatLiveCloseReason(ev: CloseEvent): string | null {
  if (ev.code === 1000 || ev.code === 1001) return null;
  const reason = (ev.reason || "").trim();
  if (/quota|exhausted|429|limit|billing/i.test(reason)) {
    return "โควต้า Gemini API เต็มชั่วคราว (Quota Exceeded) กรุณารอสักครู่หรือตรวจสอบ Billing/Quota ใน Google AI Studio ค่ะ";
  }
  if (/api key|auth|token|permission|403|401/i.test(reason)) {
    return `สิทธิ์การเชื่อมต่อ Gemini ไม่ผ่าน (${reason || ev.code}) กรุณาตรวจสอบ GEMINI_API_KEY บนเซิร์ฟเวอร์ค่ะ`;
  }
  if (reason) {
    return `สายถูกตัดจากระบบ AI (รหัส ${ev.code}): ${reason}`;
  }
  return `สายถูกตัดการเชื่อมต่อ (รหัส ${ev.code}) กรุณาลองกดเริ่มคุยใหม่อีกครั้งค่ะ`;
}
