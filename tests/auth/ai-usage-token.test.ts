import { describe, expect, it } from "vitest";
import {
  createLiveUsageReportToken,
  verifyLiveUsageReportToken,
} from "@/lib/auth/ai-usage-token";

describe("ai-usage-token HMAC protection", () => {
  const now = 1_796_000_000_000;

  it("verifies a valid token bound to the exact sessionId", () => {
    const token = createLiveUsageReportToken("sess_abc123", now);
    expect(verifyLiveUsageReportToken(token, "sess_abc123", now + 5_000)).toBe(true);
  });

  it("rejects token when sessionId does not match", () => {
    const token = createLiveUsageReportToken("sess_abc123", now);
    expect(verifyLiveUsageReportToken(token, "sess_other", now + 1_000)).toBe(false);
  });

  it("rejects expired or tampered tokens", () => {
    const token = createLiveUsageReportToken("sess_abc123", now);
    expect(verifyLiveUsageReportToken(token, "sess_abc123", now + 3 * 3_600_000)).toBe(false);
    expect(verifyLiveUsageReportToken(`${token}x`, "sess_abc123", now + 1_000)).toBe(false);
    expect(verifyLiveUsageReportToken("invalid-token", "sess_abc123", now + 1_000)).toBe(false);
  });
});
