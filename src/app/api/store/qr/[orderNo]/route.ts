import QRCode from "qrcode";
import { db } from "@/lib/db";
import { buildPromptPayPayload } from "@/domain/promptpay";
import { getActivePaymentAccount } from "@/services/payment-account.service";

interface CachedQr {
  bytes: Uint8Array;
  expiresAt: number;
}

const qrCache = new Map<string, CachedQr>();
const MAX_CACHE = 400;
const TTL_MS = 60 * 60 * 1000;

export async function GET(
  req: Request,
  context: { params: Promise<{ orderNo: string }> }
) {
  const { orderNo: rawParam } = await context.params;
  const orderNo = rawParam.replace(/\.png$/i, "").trim().toUpperCase();
  if (!orderNo) {
    return new Response("Missing orderNo", { status: 400 });
  }

  const [order, activeAccount] = await Promise.all([
    db.order.findUnique({
      where: { orderNo },
      select: { totalBaht: true, paymentMethod: true },
    }),
    getActivePaymentAccount(),
  ]);
  if (!order) {
    return new Response("QR not available", { status: 404 });
  }

  if (activeAccount.type === "BANK") {
    if (activeAccount.qrImageUrl) {
      const target = activeAccount.qrImageUrl.startsWith("http")
        ? activeAccount.qrImageUrl
        : new URL(activeAccount.qrImageUrl, req.url).toString();
      return Response.redirect(target, 302);
    }
    return new Response("QR not available for bank transfer", { status: 404 });
  }

  if (!activeAccount.accountNumber) {
    return new Response("QR not available", { status: 404 });
  }

  const cacheKey = `${orderNo}:${activeAccount.id}:${activeAccount.accountNumber}:${order.totalBaht}`;
  const now = Date.now();
  const cached = qrCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return new Response(Buffer.from(cached.bytes), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(cached.bytes.byteLength),
        "Cache-Control": "public, max-age=300",
      },
    });
  }

  const payload = buildPromptPayPayload(activeAccount.accountNumber, order.totalBaht);
  const pngBuffer = await QRCode.toBuffer(payload, {
    type: "png",
    width: 420,
    margin: 2,
  });
  const bytes = new Uint8Array(pngBuffer);

  if (qrCache.size >= MAX_CACHE) {
    const oldest = qrCache.keys().next().value;
    if (oldest) qrCache.delete(oldest);
  }
  qrCache.set(cacheKey, { bytes, expiresAt: now + TTL_MS });

  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "public, max-age=300",
    },
  });
}
