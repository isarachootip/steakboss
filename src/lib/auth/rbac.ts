import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, type SessionPayload, type UserRole } from "./session";

export const STAFF_ROLES: readonly UserRole[] = ["OWNER", "ADMIN", "PACKER"];
export const MANAGER_ROLES: readonly UserRole[] = ["OWNER", "ADMIN"];
export const OWNER_ROLES: readonly UserRole[] = ["OWNER"];
export const AGENT_ROLES: readonly UserRole[] = ["SALES_AGENT"];
export const FACTORY_ROLES: readonly UserRole[] = ["FACTORY"];

type GuardResult =
  | { ok: true; session: SessionPayload }
  | { ok: false; response: NextResponse };

export async function requireRole(
  allowedRoles: readonly UserRole[]
): Promise<GuardResult> {
  const session = await getSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" },
        { status: 401 }
      ),
    };
  }

  const liveUser = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      role: true,
      isActive: true,
      name: true,
      dcId: true,
      factoryId: true,
    },
  });
  if (!liveUser || !liveUser.isActive) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "บัญชีนี้ถูกระงับการใช้งานหรือไม่พบในระบบ" },
        { status: 401 }
      ),
    };
  }

  const effectiveRole = liveUser.role as UserRole;
  if (!allowedRoles.includes(effectiveRole)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "บัญชีของคุณไม่มีสิทธิ์เข้าถึงส่วนนี้" },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    session: {
      ...session,
      role: effectiveRole,
      name: liveUser.name,
      dcId: liveUser.dcId,
      factoryId: liveUser.factoryId,
    },
  };
}

export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.includes(role);
}

/**
 * Pure RBAC helper for Multi-DC data isolation:
 * - OWNER can query any DC (returns requestedDcId or undefined for all DCs).
 * - ADMIN / PACKER / SALES_AGENT are strictly pinned to their own session.dcId.
 */
export function resolveEffectiveDcId(
  session: Pick<SessionPayload, "role" | "dcId">,
  requestedDcId?: string | null
): string | undefined {
  if (session.role === "OWNER") {
    const clean = requestedDcId?.trim();
    return clean ? clean : undefined;
  }
  return session.dcId ?? undefined;
}

export function assertDcAccess(
  session: Pick<SessionPayload, "role" | "dcId">,
  targetDcId: string | null | undefined
): boolean {
  if (session.role === "OWNER") return true;
  if (!session.dcId || !targetDcId) return false;
  return session.dcId === targetDcId;
}

export function assertFactoryAccess(
  session: Pick<SessionPayload, "role" | "factoryId">,
  targetFactoryId: string | null | undefined
): boolean {
  if (session.role === "OWNER") return true;
  if (session.role !== "FACTORY") return false;
  if (!session.factoryId || !targetFactoryId) return false;
  return session.factoryId === targetFactoryId;
}

export async function requireAgentSession(): Promise<GuardResult> {
  return requireRole(AGENT_ROLES);
}

export async function requireFactorySession(): Promise<GuardResult> {
  const guard = await requireRole(FACTORY_ROLES);
  if (!guard.ok) return guard;
  if (!guard.session.factoryId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "บัญชีโรงงานนี้ยังไม่ได้ผูกกับโรงงานในระบบ" },
        { status: 403 }
      ),
    };
  }
  return guard;
}
