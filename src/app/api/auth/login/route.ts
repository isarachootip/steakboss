import { NextResponse } from "next/server";
import { verifyPassword } from "@/lib/auth/password";
import { setSessionCookie, type UserRole } from "@/lib/auth/session";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { resolvePostLoginRedirect } from "@/domain/user-roles";
import { loginRequestSchema } from "@/schemas/auth.schema";
import { findUserByLoginIdentifier } from "@/services/auth-customer.service";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `ลองเข้าสู่ระบบบ่อยเกินไป กรุณารออีก ${rl.retryAfterSec} วินาที` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body: unknown = await req.json();
    const parsed = loginRequestSchema.safeParse(body);
    if (!parsed.success || !parsed.data.normalized) {
      return NextResponse.json(
        { error: parsed.success ? "ข้อมูลเข้าสู่ระบบไม่ถูกต้อง" : (parsed.error.issues[0]?.message ?? "ข้อมูลเข้าสู่ระบบไม่ถูกต้อง") },
        { status: 400 }
      );
    }

    const user = await findUserByLoginIdentifier(parsed.data.normalized);
    if (
      !user ||
      !user.passwordHash ||
      !verifyPassword(parsed.data.password, user.passwordHash)
    ) {
      return NextResponse.json(
        { error: "อีเมล/เบอร์โทร หรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 }
      );
    }
    if (!user.isActive) {
      return NextResponse.json(
        { error: "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อเจ้าของร้าน" },
        { status: 403 }
      );
    }

    await setSessionCookie({
      userId: user.id,
      role: user.role as UserRole,
      name: user.name,
      dcId: user.dcId,
      factoryId: user.factoryId,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        email: user.email,
        phone: user.phone,
        dcId: user.dcId,
        factoryId: user.factoryId,
      },
      redirectTo: resolvePostLoginRedirect(user.role),
    });
  } catch (err) {
    console.error("POST /api/auth/login error", err);
    return NextResponse.json({ error: "ไม่สามารถเข้าสู่ระบบได้" }, { status: 500 });
  }
}
