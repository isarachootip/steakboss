import { roundBaht } from "./money";

export const SALES_AGENT_STATUSES = [
  "PENDING",
  "ACTIVE",
  "SUSPENDED",
  "EXPIRED",
] as const;
export type SalesAgentStatus = (typeof SALES_AGENT_STATUSES)[number];

export const SALES_AGENT_STATUS_LABELS: Record<SalesAgentStatus, string> = {
  PENDING: "รออนุมัติ",
  ACTIVE: "ใช้งานอยู่",
  SUSPENDED: "ระงับชั่วคราว",
  EXPIRED: "หมดสมาชิกภาพ",
};

export type CommissionSourceType = "SA_PLACED" | "CUSTOMER_SELF";

export const COMMISSION_ENTRY_STATUSES = [
  "PENDING",
  "ELIGIBLE",
  "PAID",
  "VOIDED",
] as const;
export type CommissionEntryStatus = (typeof COMMISSION_ENTRY_STATUSES)[number];

export const COMMISSION_STATUS_LABELS: Record<CommissionEntryStatus, string> = {
  PENDING: "รอจัดส่งสำเร็จ",
  ELIGIBLE: "พร้อมตัดรอบจ่าย",
  PAID: "โอนจ่ายแล้ว",
  VOIDED: "ยกเลิกสิทธิ์",
};

export type CommissionPayoutStatus = "DRAFT" | "PAID" | "CANCELLED";

export const DEFAULT_SA_ORDER_RATE_PCT = 6;
export const DEFAULT_SA_SELF_RATE_PCT = 3;
export const DEFAULT_SA_ANNUAL_QUOTA_BAHT = 2000;
export const SA_CYCLE_DAYS = 365;
const MS_PER_DAY = 86_400_000;

export function normalizeAgentCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}

export function generateAgentCode(sequence: number): string {
  const safeSeq = Math.max(1, Math.floor(sequence));
  return `SA-${String(safeSeq).padStart(4, "0")}`;
}

export function formatPayoutNo(yearMonth: string, sequence: number): string {
  const safeSeq = Math.max(1, Math.floor(sequence));
  return `PAY-${yearMonth}-${String(safeSeq).padStart(4, "0")}`;
}

export function computeNextCycleWindow(from: Date = new Date()): {
  cycleStartsAt: Date;
  cycleEndsAt: Date;
} {
  const cycleStartsAt = new Date(from.getTime());
  const cycleEndsAt = new Date(from.getTime() + SA_CYCLE_DAYS * MS_PER_DAY);
  return { cycleStartsAt, cycleEndsAt };
}

export interface CommissionCalculationInput {
  subtotalBaht: number;
  discountBaht: number;
  sourceType: CommissionSourceType;
  saOrderRatePct?: number;
  customerSelfRatePct?: number;
}

export interface CommissionCalculationResult {
  baseAmountBaht: number;
  ratePct: number;
  commissionBaht: number;
}

/**
 * Computes SA commission on net product subtotal (subtotal - discount), excluding cold-chain shipping.
 * - SA places order for customer: 6%
 * - Customer of SA places order themselves: 3%
 */
export function calculateOrderCommission(
  input: CommissionCalculationInput
): CommissionCalculationResult {
  const baseAmountBaht = roundBaht(
    Math.max(0, (input.subtotalBaht || 0) - Math.max(0, input.discountBaht || 0))
  );
  const saRate = Math.max(0, input.saOrderRatePct ?? DEFAULT_SA_ORDER_RATE_PCT);
  const selfRate = Math.max(0, input.customerSelfRatePct ?? DEFAULT_SA_SELF_RATE_PCT);
  const ratePct = input.sourceType === "SA_PLACED" ? saRate : selfRate;
  const commissionBaht = roundBaht((baseAmountBaht * ratePct) / 100);
  return { baseAmountBaht, ratePct, commissionBaht };
}

export interface AnnualQuotaEvaluation {
  deliveredVolumeBaht: number;
  quotaBaht: number;
  progressPct: number;
  remainingBaht: number;
  daysLeft: number;
  isMet: boolean;
  shouldExpire: boolean;
  shouldRenew: boolean;
  reminderStage: "30D" | "7D" | null;
}

export function evaluateAnnualQuota(params: {
  deliveredVolumeBaht: number;
  quotaBaht: number;
  cycleEndsAt: Date;
  now?: Date;
}): AnnualQuotaEvaluation {
  const now = params.now ?? new Date();
  const quotaBaht = roundBaht(Math.max(0, params.quotaBaht || DEFAULT_SA_ANNUAL_QUOTA_BAHT));
  const deliveredVolumeBaht = roundBaht(Math.max(0, params.deliveredVolumeBaht || 0));
  const remainingBaht = roundBaht(Math.max(0, quotaBaht - deliveredVolumeBaht));
  const progressPct =
    quotaBaht > 0
      ? Math.min(100, Math.round((deliveredVolumeBaht / quotaBaht) * 1000) / 10)
      : 100;
  const isMet = deliveredVolumeBaht >= quotaBaht;
  const diffMs = params.cycleEndsAt.getTime() - now.getTime();
  const daysLeft = Math.max(0, Math.ceil(diffMs / MS_PER_DAY));
  const cycleEnded = diffMs <= 0;

  let reminderStage: "30D" | "7D" | null = null;
  if (!cycleEnded && !isMet) {
    if (daysLeft <= 7) reminderStage = "7D";
    else if (daysLeft <= 30) reminderStage = "30D";
  }

  return {
    deliveredVolumeBaht,
    quotaBaht,
    progressPct,
    remainingBaht,
    daysLeft,
    isMet,
    shouldExpire: cycleEnded && !isMet,
    shouldRenew: cycleEnded && isMet,
    reminderStage,
  };
}

export function canBindCustomerToAgent(params: {
  existingAgentId: string | null | undefined;
  candidateAgentId: string;
  candidateAgentStatus: string;
  customerUserId?: string | null;
  agentUserId?: string | null;
}): { allowed: boolean; reason?: string } {
  if (params.existingAgentId) {
    return { allowed: false, reason: "ลูกค้านี้ผูกสังกัดตัวแทนขายอยู่แล้ว" };
  }
  if (params.candidateAgentStatus !== "ACTIVE") {
    return { allowed: false, reason: "บัญชีตัวแทนขายไม่ได้อยู่ในสถานะใช้งาน" };
  }
  if (params.customerUserId && params.agentUserId && params.customerUserId === params.agentUserId) {
    return { allowed: false, reason: "ไม่สามารถผูกบัญชีของตัวเองเป็นลูกค้าแนะนำได้" };
  }
  return { allowed: true };
}

export const PROTECTED_NON_SA_ROLES = [
  "OWNER",
  "ADMIN",
  "PACKER",
  "FACTORY",
] as const;

export function assertCanEnrollUserAsSalesAgent(role: string): void {
  if ((PROTECTED_NON_SA_ROLES as readonly string[]).includes(role)) {
    throw new Error(
      `ไม่สามารถนำบัญชีพนักงานหรือโรงงาน (${role}) มาสมัครเป็นตัวแทนขาย (SA) ได้ กรุณาใช้เบอร์โทรหรืออีเมลอื่น`
    );
  }
}
