import { describe, expect, it } from "vitest";
import {
  evaluateSlipTransferTime,
  formatThaiSlipDateTime,
  parseSlipTransferDateTime,
} from "@/domain/slip-datetime";

describe("slip-datetime domain", () => {
  it("parses ISO 8601 strings in Thailand +07:00 and normalizes Buddhist Era years", () => {
    const iso = parseSlipTransferDateTime("2026-12-22T23:21:00+07:00");
    expect(iso?.toISOString()).toBe("2026-12-22T16:21:00.000Z");

    const isoNoTz = parseSlipTransferDateTime("2026-12-22 23:21");
    expect(isoNoTz?.toISOString()).toBe("2026-12-22T16:21:00.000Z");

    // Accidental Buddhist Era year in ISO-like output (2569 -> 2026)
    const beIso = parseSlipTransferDateTime("2569-12-22T23:21:00+07:00");
    expect(beIso?.toISOString()).toBe("2026-12-22T16:21:00.000Z");
  });

  it("parses Thai bank slip date formats (short/full BE, slash, English month)", () => {
    const shortThai = parseSlipTransferDateTime("22 ธ.ค. 69 23:21");
    expect(shortThai?.toISOString()).toBe("2026-12-22T16:21:00.000Z");

    const fullThai = parseSlipTransferDateTime("22 ธันวาคม 2569 23:21:30");
    expect(fullThai?.toISOString()).toBe("2026-12-22T16:21:30.000Z");

    const slashBe = parseSlipTransferDateTime("22/12/2569 23:21");
    expect(slashBe?.toISOString()).toBe("2026-12-22T16:21:00.000Z");

    const engMonth = parseSlipTransferDateTime("22 Dec 2026 23:21");
    expect(engMonth?.toISOString()).toBe("2026-12-22T16:21:00.000Z");

    const thaiCompactWithSuffix = parseSlipTransferDateTime("22 ธ.ค. 69 - 23:21 น.");
    expect(thaiCompactWithSuffix?.toISOString()).toBe("2026-12-22T16:21:00.000Z");

    expect(parseSlipTransferDateTime("")).toBeNull();
    expect(parseSlipTransferDateTime("not a date")).toBeNull();
  });

  it("approves transfer time close to order creation and rejects old or future slips", () => {
    const orderCreatedAt = new Date("2026-12-22T23:20:00+07:00");
    const now = new Date("2026-12-22T23:30:00+07:00");

    // Normal: transferred 2 minutes after order creation
    const normal = evaluateSlipTransferTime({
      transferAt: new Date("2026-12-22T23:22:00+07:00"),
      orderCreatedAt,
      now,
    });
    expect(normal.ok).toBe(true);

    // Slight pre-transfer / clock skew (10 min before order creation) -> allowed (<= 30 min)
    const slightBefore = evaluateSlipTransferTime({
      transferAt: new Date("2026-12-22T23:10:00+07:00"),
      orderCreatedAt,
      now,
    });
    expect(slightBefore.ok).toBe(true);

    // Old slip from 2 hours before order creation -> rejected
    const tooOld = evaluateSlipTransferTime({
      transferAt: new Date("2026-12-22T21:00:00+07:00"),
      orderCreatedAt,
      now,
    });
    expect(tooOld.ok).toBe(false);
    if (!tooOld.ok) expect(tooOld.code).toBe("BEFORE_ORDER");

    // Future slip (1 hour ahead of now) -> rejected
    const inFuture = evaluateSlipTransferTime({
      transferAt: new Date("2026-12-23T00:30:00+07:00"),
      orderCreatedAt,
      now,
    });
    expect(inFuture.ok).toBe(false);
    if (!inFuture.ok) expect(inFuture.code).toBe("IN_FUTURE");

    // Missing datetime -> soft fail (MISSING_DATETIME) so adapter routes to manual review
    const missing = evaluateSlipTransferTime({
      transferAt: null,
      orderCreatedAt,
      now,
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe("MISSING_DATETIME");
  });

  it("formats slip datetime cleanly in Thailand time", () => {
    const formatted = formatThaiSlipDateTime(new Date("2026-12-22T23:21:00+07:00"));
    expect(formatted).toContain("23:21");
    expect(formatted).toContain("22");
  });
});
