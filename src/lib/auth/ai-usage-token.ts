import crypto from "node:crypto";

const TOKEN_PREFIX = "ai-usage-v1:";
const TOKEN_TTL_SECONDS = 60 * 60 * 2; // 2 hours

function getSecret(): string {
  return process.env.SESSION_SECRET?.trim() || "steakboss-dev-session-secret-fallback";
}

function sign(data: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`${TOKEN_PREFIX}${data}`)
    .digest("base64url");
}

export function createLiveUsageReportToken(
  sessionId: string,
  nowMs: number = Date.now()
): string {
  const exp = Math.floor(nowMs / 1000) + TOKEN_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ sid: sessionId, exp }), "utf8").toString(
    "base64url"
  );
  return `${payload}.${sign(payload)}`;
}

export function verifyLiveUsageReportToken(
  token: string | undefined,
  expectedSessionId: string,
  nowMs: number = Date.now()
): boolean {
  if (!token || !expectedSessionId) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return false;

  const expectedSig = sign(encoded);
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as { sid?: unknown; exp?: unknown };
    if (parsed.sid !== expectedSessionId || typeof parsed.exp !== "number") {
      return false;
    }
    return parsed.exp >= Math.floor(nowMs / 1000);
  } catch {
    return false;
  }
}
