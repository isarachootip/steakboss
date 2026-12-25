import { evaluateSlipTransferTime } from "./slip-datetime";

export interface SlipReceiverObserved {
  proxyValue?: string | null;
  accountValue?: string | null;
  displayName?: string | null;
  name?: string | null;
}

export interface ExpectedPromptPayReceiver {
  promptpayId: string;
  promptpayName: string;
}

export function isSlipAmountMatched(
  actualBaht: number | undefined | null,
  expectedBaht: number
): boolean {
  if (typeof actualBaht !== "number" || !Number.isFinite(actualBaht)) {
    return false;
  }
  return Math.abs(actualBaht - expectedBaht) < 0.01;
}

function normalizeDigits(val: string): string {
  return val.replace(/\D/g, "");
}

function matchesMaskedNumber(observedRaw: string, expectedDigits: string): boolean {
  const cleaned = observedRaw.replace(/[^0-9xX*]/g, "").toLowerCase();
  if (!cleaned || expectedDigits.length < 4) return false;

  const observedDigits = normalizeDigits(cleaned);
  if (observedDigits === expectedDigits) return true;

  // Handle Thai bank masked format e.g. "xxx-xxx-6292", "093-xxx-6292", "093xxx6292"
  const last4Expected = expectedDigits.slice(-4);
  if (observedDigits.length >= 4 && observedDigits.endsWith(last4Expected)) {
    const prefixMatch = cleaned.match(/^(\d+)/);
    if (!prefixMatch) return true;
    const prefix = prefixMatch[1]!;
    return expectedDigits.startsWith(prefix);
  }
  return false;
}

function normalizeNameTokens(name: string): string[] {
  return name
    .replace(/(นาย|นางสาว|นาง|น\.ส\.|MR\.?|MRS\.?|MS\.?)/gi, " ")
    .replace(/[^a-zA-Z0-9ก-๙\s]/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function matchesReceiverName(observedName: string, expectedName: string): boolean {
  const expectedTokens = normalizeNameTokens(expectedName);
  const observedCompact = normalizeNameTokens(observedName).join(" ");
  if (expectedTokens.length === 0 || !observedCompact) return false;
  return expectedTokens.some((token) => observedCompact.includes(token));
}

export function isSlipReceiverMatched(
  observed: SlipReceiverObserved,
  expected: ExpectedPromptPayReceiver
): boolean {
  const expectedDigits = normalizeDigits(expected.promptpayId);
  const numberCandidates = [observed.proxyValue, observed.accountValue].filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0
  );
  const nameCandidates = [observed.displayName, observed.name].filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0
  );

  // If the slip provider returned neither number nor name, cannot verify receiver
  if (numberCandidates.length === 0 && nameCandidates.length === 0) {
    return false;
  }

  const numberMatched =
    expectedDigits.length >= 4 &&
    numberCandidates.some((cand) => matchesMaskedNumber(cand, expectedDigits));
  if (numberMatched) return true;

  const nameMatched =
    expected.promptpayName.trim().length >= 2 &&
    nameCandidates.some((cand) => matchesReceiverName(cand, expected.promptpayName));
  return nameMatched;
}

export function isSlipReceiverMatchedAny(
  observed: SlipReceiverObserved,
  expectedList: ExpectedPromptPayReceiver[]
): boolean {
  if (expectedList.length === 0) return false;
  return expectedList.some((expected) => isSlipReceiverMatched(observed, expected));
}

export type SlipVerifyMode = "AUTO" | "MANUAL";

export function normalizeSlipVerifyMode(raw: string | null | undefined): SlipVerifyMode {
  return raw?.trim().toUpperCase() === "MANUAL" ? "MANUAL" : "AUTO";
}

export function resolveSlipVerifyEngine(params: {
  mode: SlipVerifyMode;
  envProvider?: string | null;
  hasGeminiKey: boolean;
  hasExternalApi: boolean;
  disableAutoGeminiInTest?: boolean;
}): string {
  if (params.mode === "MANUAL") return "manual";

  const envProv = (params.envProvider || "").trim().toLowerCase();
  const isExternalProv =
    envProv.length > 0 &&
    envProv !== "manual" &&
    envProv !== "sandbox" &&
    envProv !== "auto" &&
    envProv !== "gemini";

  if (params.hasExternalApi && isExternalProv) {
    return envProv;
  }
  if (envProv === "gemini" && params.hasGeminiKey) {
    return "gemini";
  }
  if (params.hasGeminiKey && !params.disableAutoGeminiInTest) {
    return "gemini";
  }
  return "manual";
}

export type SlipFieldValidationResult =
  | { ok: true; transferAt: Date | null }
  | { ok: false; status: "REJECTED" | "PENDING_MANUAL"; reason: string; transferAt: Date | null };

export const ADMIN_SLIP_MAX_AGE_HOURS = 24 * 7;

export function validateParsedSlipFields(params: {
  amount: number | undefined | null;
  expectedAmountBaht: number;
  receiver: SlipReceiverObserved;
  expectedPromptPayId: string;
  expectedPromptPayName: string;
  expectedReceivers?: ExpectedPromptPayReceiver[];
  transferAt: Date | null;
  requireTransferTime: boolean;
  orderCreatedAt?: Date;
  allowPreOrderTransfer?: boolean;
  maxAgeHours?: number;
  now?: Date;
}): SlipFieldValidationResult {
  if (!isSlipAmountMatched(params.amount, params.expectedAmountBaht)) {
    return {
      ok: false,
      status: "REJECTED",
      transferAt: params.transferAt,
      reason: `ยอดโอนในสลิป (${params.amount ?? "-"} บาท) ไม่ตรงกับยอดคำสั่งซื้อ (${params.expectedAmountBaht} บาท)`,
    };
  }

  const expectedReceivers =
    params.expectedReceivers && params.expectedReceivers.length > 0
      ? params.expectedReceivers
      : [{ promptpayId: params.expectedPromptPayId, promptpayName: params.expectedPromptPayName }];
  if (!isSlipReceiverMatchedAny(params.receiver, expectedReceivers)) {
    return {
      ok: false,
      status: "REJECTED",
      transferAt: params.transferAt,
      reason: `บัญชีผู้รับในสลิปไม่ตรงกับบัญชีรับเงินของร้าน (${params.expectedPromptPayId} · ${params.expectedPromptPayName})`,
    };
  }

  if (params.requireTransferTime || params.transferAt) {
    const timeCheck = evaluateSlipTransferTime({
      transferAt: params.transferAt,
      orderCreatedAt: params.allowPreOrderTransfer ? undefined : params.orderCreatedAt,
      maxAgeHours: params.maxAgeHours ?? (params.allowPreOrderTransfer ? ADMIN_SLIP_MAX_AGE_HOURS : undefined),
      now: params.now,
    });
    if (!timeCheck.ok) {
      return {
        ok: false,
        status: timeCheck.code === "MISSING_DATETIME" ? "PENDING_MANUAL" : "REJECTED",
        transferAt: timeCheck.transferAt,
        reason: timeCheck.message,
      };
    }
    return { ok: true, transferAt: timeCheck.transferAt };
  }

  return { ok: true, transferAt: null };
}
