import { roundBaht } from "@/domain/money";

export function sanitizeDecimalInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const dotIndex = cleaned.indexOf(".");
  if (dotIndex === -1) return cleaned;
  const intPart = cleaned.slice(0, dotIndex);
  const fracPart = cleaned.slice(dotIndex + 1).replace(/\./g, "").slice(0, 2);
  return `${intPart}.${fracPart}`;
}

export function sanitizeIntegerInput(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function parseDecimalValue(raw: string): number {
  if (!raw || raw === ".") return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return roundBaht(parsed);
}

export function parsePositiveIntValue(raw: string, fallback = 1): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return parsed;
}

export function formatInitialDecimal(value: number): string {
  return Number.isFinite(value) && value > 0 ? String(value) : "";
}
