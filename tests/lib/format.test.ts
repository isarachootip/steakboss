import { describe, expect, it } from "vitest";
import { formatPhoneTH, resolveShippingLabelPhones } from "@/lib/format";

describe("formatPhoneTH", () => {
  it("formats 10-digit Thai mobile numbers with hyphens", () => {
    expect(formatPhoneTH("0819207188")).toBe("081-920-7188");
    expect(formatPhoneTH("081-920-7188")).toBe("081-920-7188");
    expect(formatPhoneTH("+66 81 920 7188")).toBe("081-920-7188");
  });

  it("formats 9-digit Bangkok and regional Thai landlines", () => {
    expect(formatPhoneTH("021234567")).toBe("02-123-4567");
    expect(formatPhoneTH("035123456")).toBe("035-123-456");
  });

  it("handles empty or non-standard values gracefully", () => {
    expect(formatPhoneTH("")).toBe("");
    expect(formatPhoneTH(null)).toBe("");
    expect(formatPhoneTH(undefined)).toBe("");
    expect(formatPhoneTH("  12345  ")).toBe("12345");
  });
});

describe("resolveShippingLabelPhones", () => {
  it("returns formatted sender and recipient phones", () => {
    const result = resolveShippingLabelPhones({
      storePhone: "0812345678",
      orderPhone: "0819207188",
      userPhone: "0990001111",
    });

    expect(result).toEqual({
      senderPhone: "081-234-5678",
      recipientPhone: "081-920-7188",
    });
  });

  it("falls back to user phone when order customerPhone is empty", () => {
    const result = resolveShippingLabelPhones({
      storePhone: "081-234-5678",
      orderPhone: "   ",
      userPhone: "+66 89 555 4444",
    });

    expect(result).toEqual({
      senderPhone: "081-234-5678",
      recipientPhone: "089-555-4444",
    });
  });

  it("returns empty strings when phones are absent", () => {
    const result = resolveShippingLabelPhones({
      storePhone: "",
      orderPhone: "",
      userPhone: null,
    });

    expect(result).toEqual({
      senderPhone: "",
      recipientPhone: "",
    });
  });
});
