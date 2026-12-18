import { NextResponse } from "next/server";
import { MANAGER_ROLES, requireRole } from "@/lib/auth/rbac";
import { lineSendPromotionSchema } from "@/schemas/promotion.schema";
import { buildLinePromotionMessage } from "@/domain/line-promotion-builder";
import { getPromotionsByIds } from "@/services/promotion.service";
import { sendLinePromotionMessage } from "@/services/line-promotion.service";

function resolveBaseUrl(req: Request, override?: string): string {
  if (override && override.startsWith("https://")) return override;
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl && envUrl.startsWith("https://")) return envUrl;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
  const proto = req.headers.get("x-forwarded-proto") || "https";
  return host ? `${proto}://${host}` : "";
}

export async function POST(req: Request): Promise<NextResponse> {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = lineSendPromotionSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message ?? "ข้อมูลคำขอไม่ถูกต้อง";
      return NextResponse.json({ error: firstErr }, { status: 400 });
    }

    const promotions = await getPromotionsByIds(parsed.data.promotionIds);
    if (promotions.length === 0) {
      return NextResponse.json({ error: "ไม่พบโปรโมชันที่เลือก" }, { status: 404 });
    }

    const baseUrl = resolveBaseUrl(req, parsed.data.publicBaseUrl);
    const built = buildLinePromotionMessage(
      parsed.data.format,
      promotions,
      baseUrl,
      parsed.data.altText
    );
    if (!built.ok) {
      return NextResponse.json({ error: built.error }, { status: 400 });
    }

    const sent = await sendLinePromotionMessage({
      mode: parsed.data.mode,
      testLineUserId: parsed.data.testLineUserId,
      message: built.message,
    });

    if (!sent.ok) {
      return NextResponse.json({ error: sent.error }, { status: 502 });
    }

    return NextResponse.json({
      ok: true,
      cardCount: promotions.length,
      format: parsed.data.format,
      mode: parsed.data.mode,
      channelName: sent.channelName,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "ส่งข้อความ LINE ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
