import type { UserRole } from "@/lib/auth/session";
import type { SalesAgentStatus } from "@/domain/sales-agent";

export const ROLE_DISPLAY_LABELS: Record<UserRole, string> = {
  OWNER: "Admin ส่วนกลาง",
  ADMIN: "ผู้จัดการ DC",
  PACKER: "ทีมแพ็ค DC",
  SALES_AGENT: "ตัวแทนขาย (SA)",
  FACTORY: "โรงงาน (Factory)",
  WHOLESALE: "ลูกค้าขายส่ง",
  CUSTOMER: "ลูกค้าทั่วไป",
};

export function getRoleDisplayLabel(role: string): string {
  return ROLE_DISPLAY_LABELS[role as UserRole] ?? role;
}

export function isSafeRelativeRedirect(nextPath: string | null | undefined): boolean {
  if (!nextPath) return false;
  const trimmed = nextPath.trim();
  return trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\");
}

export function resolvePostLoginRedirect(
  role: string,
  nextPath?: string | null
): string {
  if (isSafeRelativeRedirect(nextPath)) {
    return nextPath!.trim();
  }
  if (role === "FACTORY") return "/factory";
  if (role === "SALES_AGENT") return "/sa";
  if (role === "OWNER" || role === "ADMIN" || role === "PACKER") return "/admin";
  return "/account";
}

export function canPlaceSaAssistedOrder(status: string): boolean {
  return (status as SalesAgentStatus) === "ACTIVE";
}
