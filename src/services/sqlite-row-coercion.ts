export type SqlRow = Record<string, unknown>;

export const asStr = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : v == null ? fallback : String(v);

export const asOptStr = (v: unknown): string | null =>
  v == null || v === "" ? null : String(v);

export const asNum = (v: unknown, fallback = 0): number =>
  typeof v === "number" && Number.isFinite(v) ? v : Number(v ?? fallback) || fallback;

export const asBool = (v: unknown): boolean => v === true || v === 1 || v === "1";

export const asIso = (v: unknown): string | null => {
  if (v == null || v === "") return null;
  if (typeof v === "number") return new Date(v).toISOString();
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
