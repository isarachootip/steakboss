import type { LinePromotionMessage } from "@/domain/line-promotion-types";

export type LineDeliveryMode = "broadcast" | "push";

export interface SendLinePromotionParams {
  mode: LineDeliveryMode;
  testLineUserId?: string;
  message: LinePromotionMessage;
  token?: string;
  fetchFn?: typeof fetch;
}

export interface SendLinePromotionResult {
  ok: boolean;
  error?: string;
  channelName: string;
}

export async function sendLinePromotionMessage(
  params: SendLinePromotionParams
): Promise<SendLinePromotionResult> {
  const channelName = "STEAKBOSS DC LINE OA";
  const token = (params.token ?? process.env.LINE_CHANNEL_ACCESS_TOKEN ?? "").trim();
  if (!token) {
    return {
      ok: false,
      channelName,
      error: "ไม่พบ LINE_CHANNEL_ACCESS_TOKEN ในการตั้งค่าระบบ (.env)",
    };
  }

  const isPush = params.mode === "push";
  const targetUserId = params.testLineUserId?.trim();
  if (isPush && !targetUserId) {
    return {
      ok: false,
      channelName,
      error: "กรุณาระบุ LINE User ID สำหรับการส่งทดสอบ",
    };
  }

  const endpoint = isPush
    ? "https://api.line.me/v2/bot/message/push"
    : "https://api.line.me/v2/bot/message/broadcast";

  const payload = isPush
    ? { to: targetUserId, messages: [params.message] }
    : { messages: [params.message] };

  const fetchImpl = params.fetchFn ?? fetch;

  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => "");
      return {
        ok: false,
        channelName,
        error: `LINE API ส่งไม่สำเร็จ (${response.status}): ${bodyText.slice(0, 300)}`,
      };
    }

    return { ok: true, channelName };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Network error";
    return {
      ok: false,
      channelName,
      error: `ไม่สามารถเชื่อมต่อ LINE API ได้: ${msg}`,
    };
  }
}
