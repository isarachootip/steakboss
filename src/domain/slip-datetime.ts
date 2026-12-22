export type SlipTimeEvalResult =
  | { ok: true; transferAt: Date }
  | {
      ok: false;
      code: "MISSING_DATETIME" | "BEFORE_ORDER" | "TOO_OLD" | "IN_FUTURE";
      transferAt: Date | null;
      message: string;
    };

const THAI_MONTHS: Readonly<Record<string, number>> = {
  "ม.ค.": 1, "มกราคม": 1,
  "ก.พ.": 2, "กุมภาพันธ์": 2,
  "มี.ค.": 3, "มีนาคม": 3,
  "เม.ย.": 4, "เมษายน": 4,
  "พ.ค.": 5, "พฤษภาคม": 5,
  "มิ.ย.": 6, "มิถุนายน": 6,
  "ก.ค.": 7, "กรกฎาคม": 7,
  "ส.ค.": 8, "สิงหาคม": 8,
  "ก.ย.": 9, "กันยายน": 9,
  "ต.ค.": 10, "ตุลาคม": 10,
  "พ.ย.": 11, "พฤศจิกายน": 11,
  "ธ.ค.": 12, "ธันวาคม": 12,
};

const ENG_MONTHS: Readonly<Record<string, number>> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

function normalizeYear(rawYear: number, preferBuddhist2Digit: boolean): number {
  if (rawYear >= 2400) return rawYear - 543;
  if (rawYear >= 100) return rawYear;
  if (preferBuddhist2Digit || rawYear >= 60) return 2500 + rawYear - 543;
  return 2000 + rawYear;
}

function buildBangkokDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0
): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}+07:00`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseSlipTransferDateTime(raw: string | null | undefined): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return null;

  // 1) ISO-like: YYYY-MM-DD[T ]HH:mm(:ss)?(Z|±HH:MM)?
  const isoMatch = cleaned.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/i
  );
  if (isoMatch) {
    const year = normalizeYear(Number(isoMatch[1]), false);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const hour = Number(isoMatch[4]);
    const minute = Number(isoMatch[5]);
    const second = isoMatch[6] ? Number(isoMatch[6]) : 0;
    const tz = isoMatch[7];
    if (tz) {
      const normalized = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}${tz}`;
      const parsed = new Date(normalized);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    return buildBangkokDate(year, month, day, hour, minute, second);
  }

  // 2) Numeric DD/MM/YYYY or DD-MM-YYYY with HH:mm(:ss)?
  const slashMatch = cleaned.match(
    /(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\D+(\d{1,2}):(\d{2})(?::(\d{2}))?/
  );
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    const year = normalizeYear(Number(slashMatch[3]), false);
    return buildBangkokDate(
      year,
      month,
      day,
      Number(slashMatch[4]),
      Number(slashMatch[5]),
      slashMatch[6] ? Number(slashMatch[6]) : 0
    );
  }

  // 3) Thai or English named month: "22 ธ.ค. 69 23:21", "22 Dec 2026 23:21"
  const namedMatch = cleaned.match(
    /(\d{1,2})\s+([ก-๙a-zA-Z.]+)\s+(\d{2,4})[\s,\-–]+(\d{1,2}):(\d{2})(?::(\d{2}))?/
  );
  if (namedMatch) {
    const day = Number(namedMatch[1]);
    const monthToken = namedMatch[2]!;
    const rawYear = Number(namedMatch[3]);
    const thaiMonth = THAI_MONTHS[monthToken];
    const engMonth = ENG_MONTHS[monthToken.toLowerCase().replace(/\.$/, "")];
    const month = thaiMonth ?? engMonth;
    if (!month) return null;
    const year = normalizeYear(rawYear, Boolean(thaiMonth));
    return buildBangkokDate(
      year,
      month,
      day,
      Number(namedMatch[4]),
      Number(namedMatch[5]),
      namedMatch[6] ? Number(namedMatch[6]) : 0
    );
  }

  return null;
}

export function formatThaiSlipDateTime(date: Date): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function evaluateSlipTransferTime(params: {
  transferAt: Date | null;
  orderCreatedAt?: Date | null;
  now?: Date;
  toleranceBeforeOrderMin?: number;
  toleranceFutureMin?: number;
  maxAgeHours?: number;
}): SlipTimeEvalResult {
  const {
    transferAt,
    orderCreatedAt,
    now = new Date(),
    toleranceBeforeOrderMin = 30,
    toleranceFutureMin = 15,
    maxAgeHours = 48,
  } = params;

  if (!transferAt || Number.isNaN(transferAt.getTime())) {
    return {
      ok: false,
      code: "MISSING_DATETIME",
      transferAt: null,
      message: "ไม่สามารถอ่านวัน-เวลาโอนบนสลิปได้ ส่งต่อให้แอดมินตรวจสอบแล้วครับ",
    };
  }

  const maxFutureMs = now.getTime() + toleranceFutureMin * 60_000;
  if (transferAt.getTime() > maxFutureMs) {
    return {
      ok: false,
      code: "IN_FUTURE",
      transferAt,
      message: `วัน-เวลาโอนบนสลิป (${formatThaiSlipDateTime(transferAt)}) เกินเวลาปัจจุบัน กรุณาตรวจสอบสลิปอีกครั้ง`,
    };
  }

  if (orderCreatedAt && !Number.isNaN(orderCreatedAt.getTime())) {
    const earliestMs = orderCreatedAt.getTime() - toleranceBeforeOrderMin * 60_000;
    if (transferAt.getTime() < earliestMs) {
      return {
        ok: false,
        code: "BEFORE_ORDER",
        transferAt,
        message: `วัน-เวลาโอนบนสลิป (${formatThaiSlipDateTime(transferAt)}) เก่ากว่าเวลาสั่งซื้อ (${formatThaiSlipDateTime(orderCreatedAt)}) กรุณาแนบสลิปที่โอนสำหรับออเดอร์นี้`,
      };
    }
    return { ok: true, transferAt };
  }

  const oldestAllowedMs = now.getTime() - maxAgeHours * 3_600_000;
  if (transferAt.getTime() < oldestAllowedMs) {
    return {
      ok: false,
      code: "TOO_OLD",
      transferAt,
      message: `วัน-เวลาโอนบนสลิป (${formatThaiSlipDateTime(transferAt)}) เก่าเกินกำหนด กรุณาตรวจสอบหรือติดต่อแอดมิน`,
    };
  }

  return { ok: true, transferAt };
}
