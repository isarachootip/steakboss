import { describe, expect, it } from "vitest";
import {
  isSlipAmountMatched,
  isSlipReceiverMatched,
  isSlipReceiverMatchedAny,
  validateParsedSlipFields,
} from "@/domain/slip-verifier";

describe("slip-verifier domain", () => {
  const expected = {
    promptpayId: "0932896292",
    promptpayName: "วรัป เจริญโพธิ์",
  };

  it("matches exact and satang amounts within 0.01 baht", () => {
    expect(isSlipAmountMatched(368, 368)).toBe(true);
    expect(isSlipAmountMatched(168.75, 168.75)).toBe(true);
    expect(isSlipAmountMatched(367.9, 368)).toBe(false);
    expect(isSlipAmountMatched(undefined, 368)).toBe(false);
  });

  it("matches full PromptPay ID, Thai masked PromptPay IDs, and Thai account name", () => {
    expect(isSlipReceiverMatched({ proxyValue: "0932896292" }, expected)).toBe(true);
    expect(isSlipReceiverMatched({ proxyValue: "093-xxx-6292" }, expected)).toBe(true);
    expect(isSlipReceiverMatched({ proxyValue: "xxx-xxx-6292" }, expected)).toBe(true);
    expect(
      isSlipReceiverMatched({ displayName: "นาย วรัป เจริญโพธิ์" }, expected)
    ).toBe(true);
  });

  it("rejects mismatched receiver accounts or missing receiver info", () => {
    expect(isSlipReceiverMatched({ proxyValue: "081-xxx-9999" }, expected)).toBe(false);
    expect(isSlipReceiverMatched({ proxyValue: "089-xxx-6292" }, expected)).toBe(false);
    expect(
      isSlipReceiverMatched({ displayName: "นาย สมชาย ใจดี" }, expected)
    ).toBe(false);
    expect(isSlipReceiverMatched({}, expected)).toBe(false);
  });

  it("matches against any allowed receiving account (PromptPay or bank account)", () => {
    const receivers = [
      { promptpayId: "0636395619", promptpayName: "อิศระ ชูทิพย์" },
      { promptpayId: "123-4-56789-0", promptpayName: "บจก. สเต็กบอสส์" },
    ];
    expect(isSlipReceiverMatchedAny({ proxyValue: "063-xxx-5619" }, receivers)).toBe(true);
    expect(isSlipReceiverMatchedAny({ accountValue: "xxx-x-x6789-0" }, receivers)).toBe(true);
    expect(isSlipReceiverMatchedAny({ displayName: "นาย อิศระ ชูทิพย์" }, receivers)).toBe(true);
    expect(isSlipReceiverMatchedAny({ proxyValue: "081-xxx-9999", displayName: "สมชาย" }, receivers)).toBe(false);
    expect(isSlipReceiverMatchedAny({ proxyValue: "0636395619" }, [])).toBe(false);
  });

  it("rejects pre-order slip (>30m before order) for customers, but allows up to 7 days for admin-attached slips", () => {
    const orderCreatedAt = new Date("2026-12-25T22:34:00+07:00");
    const now = new Date("2026-12-25T22:35:00+07:00");
    const earlierSameDay = new Date("2026-12-25T15:11:00+07:00");
    const baseParams = {
      amount: 246,
      expectedAmountBaht: 246,
      receiver: { proxyValue: "093-xxx-6292", displayName: "นาย วรัป เจริญโพธิ์" },
      expectedPromptPayId: expected.promptpayId,
      expectedPromptPayName: expected.promptpayName,
      transferAt: earlierSameDay,
      requireTransferTime: true,
      orderCreatedAt,
      now,
    };

    const customerRes = validateParsedSlipFields(baseParams);
    expect(customerRes.ok).toBe(false);
    if (!customerRes.ok) expect(customerRes.status).toBe("REJECTED");

    const adminRes = validateParsedSlipFields({
      ...baseParams,
      allowPreOrderTransfer: true,
    });
    expect(adminRes.ok).toBe(true);

    // Still rejects slips older than 7 days even for admin
    const tenDaysAgo = new Date("2026-12-15T10:00:00+07:00");
    const tooOldAdminRes = validateParsedSlipFields({
      ...baseParams,
      transferAt: tenDaysAgo,
      allowPreOrderTransfer: true,
    });
    expect(tooOldAdminRes.ok).toBe(false);

    // Still rejects future timestamps even for admin
    const futureRes = validateParsedSlipFields({
      ...baseParams,
      transferAt: new Date("2026-12-26T02:00:00+07:00"),
      allowPreOrderTransfer: true,
    });
    expect(futureRes.ok).toBe(false);
  });
});
