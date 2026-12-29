import { NextResponse } from "next/server";
import { setSessionCookie, type UserRole } from "@/lib/auth/session";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { resolvePostLoginRedirect } from "@/domain/user-roles";
import { registerCustomerSchema } from "@/schemas/auth.schema";
import { registerCustomerAccount } from "@/services/auth-customer.service";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`register:${ip}`, {
    limit: 6,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `สมัครสมาชิกบ่อยเกินไป กรุณารออีก ${rl.retryAfterSec} วินาที` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body: unknown = await req.json();
    const parsed = registerCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลสมัครสมาชิกไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const user = await registerCustomerAccount(parsed.data);
    await setSessionCookie({
      userId: user.id,
      role: user.role as UserRole,
      name: user.name,
      dcId: user.dcId,
      factoryId: user.factoryId,
    });

    return NextResponse.json(
      {
        user,
        redirectTo: resolvePostLoginRedirect(user.role),
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "ไม่สามารถสมัครสมาชิกได้";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
